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
  onState, onMeter, clock = window }) {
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

  function finish(run, status, reason, result) {
    if (run !== current) return
    current = null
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
    if (run.id) safely(() => bridge.end(run.id))
    onMeter(0, result ? result.count / targetRate : 0)
    transition('finishAudio', { status, reason, clipped: result?.clipped === true })
  }

  function cancel() {
    if (current) finish(current, 'cancelled', 'cancelled')
  }

  function stop() {
    const run = current
    if (!run || state.status !== 'capturing') return
    transition('finalize')
    releaseInput(run)
    later(run, 1500, () => finish(run, 'error', 'processing'))
    try {
      run.node.port.postMessage('finish')
    } catch {
      finish(run, 'error', 'processing')
    }
  }

  function receive(run, data) {
    if (current !== run) return
    if (!outcomes.includes(data?.outcome) || !Number.isSafeInteger(data.count) ||
        data.count < 0 || data.count > maxSamples || typeof data.clipped !== 'boolean' ||
        (state.status !== 'finalizing' && data.count !== maxSamples)) {
      return finish(run, 'error', 'processing')
    }
    if (state.status === 'capturing') transition('finalize')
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
          onMeter(level, Math.min(limitSeconds, (clock.performance.now() - run.started) / 1000))
        }
        run.frame = clock.requestAnimationFrame(tick)
      } catch {
        finish(run, 'error', 'processing')
      }
    }
    run.frame = clock.requestAnimationFrame(tick)
  }

  function listen(run, target, type, handler) {
    target.addEventListener(type, handler)
    run.listeners.push(() => target.removeEventListener(type, handler))
  }

  async function start(deviceId = '') {
    if (current) return
    const run = { timers: [], listeners: [] }
    current = run
    onMeter(0, 0)
    transition('requestAudio')
    const fail = reason => finish(run, 'error', reason)
    if (!media?.getUserMedia || !bridge) return fail('unsupported')
    if (pendingRequests.has(media)) return fail('pending')
    const timeout = later(run, 10000, () => fail('timeout'))
    try {
      const id = await bridge.begin()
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
      onState({ status: 'requesting', permission, opening: true })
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
      run.node = createNode(context)
      run.node.onprocessorerror = () => fail('processing')
      run.node.port.onmessage = event => receive(run, event.data)
      run.source = context.createMediaStreamSource(stream)
      run.analyser = context.createAnalyser()
      run.analyser.fftSize = 2048
      run.source.connect(run.analyser)
      run.analyser.connect(run.node)
      clock.clearTimeout(opening)
      transition('capture')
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

  return { start, stop, cancel, interrupt }
}
