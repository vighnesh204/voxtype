const { targetRate } = require('../../src/core/audio/analysis.js')
const { defaultModelId } = require('../../src/core/transcription/catalog.js')
const { createWhisperAdapter, readiness } = require('./engine.cjs')
const { parseRequest, takeAudio, audioError, normalizeResult } = require('./validation.cjs')

function cleanup(action) {
  try { Promise.resolve(action()).catch(() => {}) } catch { /* Never surface adapter exceptions. */ }
}

// Only the main recording coordinator can authorize a finalized session.
function createTranscription({ engine = createWhisperAdapter(), timeoutMs = 30000, clock = globalThis,
  modelId = defaultModelId, progress = () => {} } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300000) {
    throw new RangeError('Invalid transcription timeout')
  }
  let sequence = 0
  let lastSession = 0
  let active = null
  let disposed = false
  let state = { phase: 'idle' }

  async function getStatus() {
    if (disposed) return 'error'
    if (active) return 'busy'
    try {
      const report = await engine.getStatus({ modelId })
      if (disposed) return 'error'
      return active ? 'busy' : readiness(report, modelId)
    } catch { return 'error' }
  }

  function finish(run, code, result) {
    if (active !== run) return
    active = null
    clock.clearTimeout(run.timer)
    const { sessionId, requestId } = run.context
    if (run.pcm) {
      // Adapters must only borrow the submitted view. A detached store means
      // the contract was violated and the reply cannot be accepted.
      if (!run.pcm.buffer.detached) new Float32Array(run.pcm.buffer).fill(0)
      else if (!code) {
        code = 'processing-failed'
        result = undefined
      }
      run.pcm = null
    }
    const phase = code === 'cancelled' ? 'cancelled' : code ? 'error' : 'completed'
    state = { phase, sessionId, requestId, ...(code && { code }) }
    // Keep only phase and IDs in coordinator state. No transcript cache.
    run.resolve(result ? { ...state, result } : { ...state })
    if (code) {
      run.controller.abort()
      if (run.started) cleanup(() => engine.cancel(run.context))
    }
  }

  // The timer can be delayed by synchronous code. Check the monotonic clock
  // again before each step and before accepting a reply.
  function live(run) {
    if (active !== run) return false
    if (clock.performance.now() < run.deadline) return true
    finish(run, 'timeout')
    return false
  }

  async function processAudio(run) {
    let failure = 'invalid-audio'
    try {
      const problem = audioError(run.pcm)
      if (problem) return finish(run, problem)
      if (!live(run)) return
      state.phase = 'checking'
      failure = 'error'
      run.started = true
      const report = await engine.getStatus(run.context)
      if (!live(run)) return
      const status = readiness(report, run.context.modelId)
      if (status !== 'ready') return finish(run, status)

      state.phase = 'preparing'
      failure = 'initialization-failed'
      await engine.initialize(run.context)
      if (!live(run)) return

      state.phase = 'transcribing'
      progress(run.context.sessionId, state.phase)
      if (!live(run)) return
      failure = 'processing-failed'
      const audioMs = Math.ceil(run.pcm.length * 1000 / targetRate)
      const reply = await engine.transcribe({
        ...run.context, pcm: run.pcm, sampleRate: targetRate, channels: 1,
      })
      if (!live(run)) return
      failure = 'invalid-result'
      const { code, result } = normalizeResult(reply, run.context, audioMs)
      if (live(run)) finish(run, code, result)
    } catch {
      if (live(run)) finish(run, failure)
    }
  }

  function submit(input) {
    const reject = code => Promise.resolve({ phase: 'error', code })
    if (disposed) return reject('shutdown')
    if (active) return reject('busy')
    let request
    try { request = parseRequest(input) } catch { return reject('invalid-request') }
    if (request.code) return reject(request.code)
    if (request.sessionId <= lastSession) return reject('stale-session')
    lastSession = request.sessionId
    const controller = new AbortController()
    const context = Object.freeze({ ...request, requestId: ++sequence, signal: controller.signal })
    const { promise, resolve } = Promise.withResolvers()
    const run = { context, controller, resolve, deadline: clock.performance.now() + timeoutMs }
    active = run
    state = { phase: 'validating', sessionId: context.sessionId, requestId: context.requestId }
    run.timer = clock.setTimeout(() => finish(run, 'timeout'), timeoutMs)
    try {
      run.pcm = takeAudio(input)
      queueMicrotask(() => { if (live(run)) processAudio(run) })
    } catch { finish(run, 'invalid-audio') }
    return promise
  }

  function cancel(sessionId, requestId) {
    if (!active || active.context.sessionId !== sessionId || active.context.requestId !== requestId) return false
    finish(active, 'cancelled')
    return true
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (active) finish(active, 'cancelled')
    cleanup(() => engine.dispose())
  }

  return { getStatus, getState: () => ({ ...state }), submit, cancel, dispose }
}

module.exports = { createTranscription }
