import { initialSession, reduceSession } from '../../../core/session.js'
import { levels, limitSeconds, maxSamples, smoothLevel, targetRate, warningSeconds } from '../../../core/audio/analysis.js'

const pendingRequests = new WeakSet()
const outcomes = ['ok', 'short', 'empty', 'silent', 'invalid']
const errors = {
  NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing',
  NotReadableError: 'unavailable', AbortError: 'unavailable', OverconstrainedError: 'constraints',
}

export async function listInputs(media) {
  const devices = await media.enumerateDevices()
  return devices.filter(device => device.kind === 'audioinput' && device.deviceId !== 'default')
    .map(({ deviceId, label }, index) => ({ id: deviceId, label: label || 'Microphone ' + (index + 1) }))
}

function safely(action) {
  try { action()?.catch?.(() => {}) } catch { /* Continue releasing other resources. */ }
}

function stopTracks(stream) {
  for (const track of stream.getTracks()) safely(() => track.stop())
}

export function createMicrophone({ media, bridge, createContext, createNode, workletURL,
  onState, onMeter, onSpeech = () => {}, clock = window }) {
  let state = initialSession
  let current = null
  let permission = 'unknown'

  function transition(type, details = {}) {
    state = reduceSession(state, { type, sessionId: state.sessionId, outcome: details.status })
    onState({ ...details, status: state.status, permission })
  }

  function later(run, ms, callback) {
    const handle = clock.setTimeout(() => {
      if (current === run) callback()
    }, ms)
    run.timers.push(handle)
    return handle
  }

  function releaseInput(run) {
    if (run.tick !== undefined) clock.clearTimeout(run.tick)
    for (const handle of run.timers) clock.clearTimeout(handle)
    run.timers.length = 0
    if (run.frame !== undefined) {
      clock.cancelAnimationFrame(run.frame)
      run.frame = undefined
    }
    for (const remove of run.listeners.splice(0)) safely(remove)
    if (run.stream) stopTracks(run.stream)
    run.stream = null
    safely(() => run.source?.disconnect())
    safely(() => run.analyser?.disconnect())
    run.source = run.analyser = null
  }

  function closeCapture(run) {
    releaseInput(run)
    if (run.node) {
      run.node.port.onmessage = null
      run.node.onprocessorerror = null
      safely(() => run.node.port.postMessage('discard'))
      safely(() => run.node.port.close())
      safely(() => run.node.disconnect())
    }
    if (run.context) {
      run.context.onstatechange = null
      safely(() => run.context.close())
    }
    run.node = run.context = null
  }

  function finish(run, status, reason, result, response) {
    if (run !== current) return
    current = null
    closeCapture(run)
    if (run.id) safely(() => bridge.end(run.id, reason))
    onMeter(0, result ? result.count / targetRate : 0)
    transition('finishAudio', { status, reason, shortcut: run.shortcut, dictation: run.dictation, clipped: result?.clipped === true })
    if (run.dictation) onSpeech(response ?? (status === 'cancelled'
      ? { phase: 'cancelled' } : { phase: 'error', code: reason }))
  }

  function cancel() {
    if (current) finish(current, 'cancelled', 'cancelled')
  }

  function stop(id) {
    const run = current
    if (!run || (id !== undefined && id !== run.id) || state.status !== 'capturing') return
    transition('finalize')
    releaseInput(run)
    safely(() => bridge.phase?.(run.id, 'finalizing'))
    later(run, 1500, () => finish(run, 'error', 'processing'))
    try {
      run.node.port.postMessage('finish')
    } catch {
      finish(run, 'error', 'processing')
    }
  }

  async function submit(run, data) {
    run.processing = true
    closeCapture(run)
    onSpeech({ phase: 'processing' })
    try {
      if (!(data.pcm instanceof Float32Array) || data.pcm.length !== data.count ||
          data.pcm.byteLength !== data.pcm.buffer.byteLength) throw Error()
      // receive() clears the renderer view as soon as the synchronous IPC copy returns.
      const reply = await bridge.submit(run.id, data.pcm)
      if (!['completed', 'cancelled', 'error'].includes(reply?.phase)) throw Error()
      finish(run, reply.phase, reply.phase === 'completed' ? 'ok' : 'cancelled', data, reply)
    } catch { finish(run, 'error', 'processing') }
  }

  function receive(run, data) {
    try {
      if (current !== run || run.processing) return
      receiveSummary(run, data)
    } finally {
      if (data?.pcm instanceof Float32Array) data.pcm.fill(0)
    }
  }

  function receiveSummary(run, data) {
    if (!outcomes.includes(data?.outcome) || !Number.isSafeInteger(data.count) ||
        data.count < 0 || data.count > maxSamples || typeof data.clipped !== 'boolean' ||
        (state.status !== 'finalizing' && data.count !== maxSamples)) {
      return finish(run, 'error', 'processing')
    }
    if (state.status === 'capturing') {
      transition('finalize')
      safely(() => bridge.phase?.(run.id, 'finalizing'))
    }
    if (run.dictation && data.outcome === 'ok') return submit(run, data)
    finish(run, data.outcome === 'invalid' ? 'error' : 'completed', data.outcome, data)
  }

  function animate(run) {
    const samples = new Float32Array(run.analyser.fftSize)
    let last = -Infinity
    let level = 0
    function tick(time) {
      if (current !== run || state.status !== 'capturing') return
      try {
        if (time - last >= 65) {
          last = time
          run.analyser.getFloatTimeDomainData(samples)
          level = smoothLevel(level, levels(samples).rms)
          const seconds = Math.min(limitSeconds, (clock.performance.now() - run.started) / 1000)
          if (!run.shortcut) onMeter(level, seconds)
          if (bridge.level && !run.sending) {
            run.sending = true
            Promise.resolve(bridge.level(run.id, level, seconds))
              .catch(() => finish(run, 'error', 'processing'))
              .finally(() => { run.sending = false })
          }
        }
        if (run.shortcut) run.tick = clock.setTimeout(() => tick(clock.performance.now()), 75)
        else run.frame = clock.requestAnimationFrame(tick)
      } catch {
        finish(run, 'error', 'processing')
      }
    }
    if (run.shortcut) tick(clock.performance.now())
    else run.frame = clock.requestAnimationFrame(tick)
  }

  function listen(run, target, type, handler) {
    target.addEventListener(type, handler)
    run.listeners.push(() => target.removeEventListener(type, handler))
  }

  async function start(deviceId = '', shortcutId = null, dictation = false) {
    if (current) {
      if (shortcutId) safely(() => bridge.end(shortcutId, 'busy'))
      return
    }
    const run = { timers: [], listeners: [], id: shortcutId, shortcut: Boolean(shortcutId), dictation: dictation && !shortcutId }
    current = run
    if (run.dictation) onSpeech({ phase: 'requesting' })
    onMeter(0, 0)
    transition('requestAudio')
    const fail = reason => finish(run, 'error', reason)
    if (!media?.getUserMedia || !bridge) return fail('unsupported')
    if (pendingRequests.has(media)) return fail('pending')
    const timeout = later(run, 10000, () => fail('timeout'))
    try {
      const id = shortcutId ?? await (run.dictation ? bridge.beginDictation() : bridge.begin())
      if (current !== run) {
        if (id) safely(() => bridge.end(id))
        return
      }
      if (!id) return fail('busy')
      run.id = id
      const audio = deviceId ? { deviceId: { exact: deviceId } } : true
      let stream
      pendingRequests.add(media)
      try {
        stream = await media.getUserMedia({ audio, video: false })
      } finally {
        pendingRequests.delete(media)
      }
      if (current !== run) return stopTracks(stream)
      run.stream = stream
      clock.clearTimeout(timeout)
      const track = stream.getAudioTracks()[0]
      if (!track || stream.getTracks().length !== 1 || track.readyState !== 'live') return fail('missing')
      permission = 'granted'
      run.started = clock.performance.now()
      onState({ status: 'requesting', permission, opening: true, shortcut: run.shortcut })
      const opening = later(run, 5000, () => fail('processing'))
      listen(run, track, 'ended', () => fail('disconnected'))
      listen(run, track, 'mute', () => fail('unavailable'))
      // Fail closed on topology changes, including a new system default.
      listen(run, media, 'devicechange', () => fail('changed'))
      if (!await bridge.acquired(id)) return fail('timeout')
      if (current !== run) return
      const context = createContext()
      run.context = context
      if (!context.audioWorklet) return fail('unsupported')
      await context.resume()
      if (current !== run) return
      if (context.state !== 'running') return fail('processing')
      context.onstatechange = () => {
        if (context.state !== 'running') fail('processing')
      }
      await context.audioWorklet.addModule(workletURL)
      if (current !== run) return
      if (track.readyState !== 'live' || track.muted) return fail('disconnected')
      run.node = createNode(context, run.dictation)
      run.node.onprocessorerror = () => fail('processing')
      run.node.port.onmessage = event => receive(run, event.data)
      run.source = context.createMediaStreamSource(stream)
      run.analyser = context.createAnalyser()
      run.analyser.fftSize = 2048
      run.source.connect(run.analyser)
      run.analyser.connect(run.node)
      clock.clearTimeout(opening)
      transition('capture')
      if (run.dictation) onSpeech({ phase: 'recording' })
      if (bridge.phase && !await bridge.phase(run.id, 'capturing')) return fail('processing')
      if (current !== run || state.status !== 'capturing') return
      const elapsed = clock.performance.now() - run.started
      later(run, warningSeconds * 1000 - elapsed, () => {
        onState({ status: 'capturing', permission, warning: true })
      })
      later(run, limitSeconds * 1000 - elapsed, stop)
      animate(run)
    } catch (error) {
      if (current !== run) return
      const reason = run.stream ? 'processing' : errors[error?.name] ?? 'unavailable'
      if (reason === 'denied') permission = 'denied'
      fail(reason)
    }
  }

  function interrupt(id) {
    if (current && (!current.id || current.id === id)) cancel()
  }

  return {
    start, stop, cancel, interrupt,
    progress(id, phase) {
      if (current?.processing && current.id === id && ['transcribing', 'formatting'].includes(phase)) onSpeech({ phase })
    },
    get dictation() { return Boolean(current?.dictation) },
    cancelManual() { if (current && !current.shortcut) cancel() },
    get shortcut() { return Boolean(current?.shortcut) },
  }
}
