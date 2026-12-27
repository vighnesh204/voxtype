import assert from 'node:assert/strict'
import test from 'node:test'
import { getEventListeners } from 'node:events'
import { createMicrophone, listInputs } from '../src/renderer/features/microphone/microphoneService.js'
import { initialSession, reduceSession } from '../src/core/session.js'
import { microphoneStatus } from '../src/core/features.js'

const summary = { outcome: 'ok', count: 16000, clipped: false }

function fixture(onSpeech) {
  let now = 0
  let serial = 0
  const timers = new Map()
  const frames = new Map()
  const states = []
  const meter = []
  const requests = []
  const ends = []
  const clock = {
    performance: { now: () => now },
    setTimeout(fn, ms) { timers.set(fn, now + ms); return fn },
    clearTimeout: fn => timers.delete(fn),
    requestAnimationFrame(fn) { frames.set(fn, fn); return fn },
    cancelAnimationFrame: fn => frames.delete(fn),
  }
  function tick(ms) {
    now += ms
    for (const [fn, due] of timers) if (due <= now) {
      timers.delete(fn)
      fn()
    }
    for (const fn of [...frames.keys()]) {
      frames.delete(fn)
      fn(now)
    }
  }
  const track = Object.assign(new EventTarget(), {
    readyState: 'live', stops: 0,
    stop() { this.stops++; this.readyState = 'ended' },
  })
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
  const media = Object.assign(new EventTarget(), {
    async getUserMedia(options) { requests.push(options); track.readyState = 'live'; return stream },
  })
  const bridge = {
    begin: async () => ++serial,
    acquired: async id => id === serial,
    end: id => ends.push(id),
  }
  function makeNode() {
    return {
      connect(next) { this.connected = next },
      disconnect() { this.disconnected = true },
    }
  }
  const source = makeNode()
  const analyser = Object.assign(makeNode(), { getFloatTimeDomainData: samples => samples.fill(0.1) })
  const node = Object.assign(makeNode(), {
    port: { sent: [], postMessage(data) { this.sent.push(data) }, close() { this.closed = true } },
  })
  const context = {
    state: 'running', audioWorklet: { async addModule(url) { assert.equal(url, 'local.js') } },
    resume: async () => {}, close() { this.state = 'closed' },
    createAnalyser: () => analyser, createMediaStreamSource: () => source,
  }
  const service = createMicrophone({
    clock, media, bridge, onSpeech, createContext: () => context, createNode: () => node, workletURL: 'local.js',
    onState: state => states.push(state), onMeter: (level, seconds) => meter.push({ level, seconds }),
  })
  function released() {
    assert.equal(timers.size, 0)
    assert.equal(frames.size, 0)
    assert.equal(getEventListeners(track, 'ended').length, 0)
    assert.equal(getEventListeners(track, 'mute').length, 0)
    assert.equal(getEventListeners(media, 'devicechange').length, 0)
    assert.equal(track.stops, 1)
    assert.equal(context.state, 'closed')
    assert.equal(node.port.closed, true)
    assert.equal(node.port.onmessage, null)
    assert.equal(node.onprocessorerror, null)
    assert.ok(source.disconnected && analyser.disconnected && node.disconnected)
    assert.deepEqual(ends, [1])
  }
  return { ...service, bridge, track, stream, media, source, analyser, context, node, tick, states, meter,
    requests, ends, timers, released, last: () => states.at(-1) }
}

test('dictation releases tracks before submission and ignores cancelled replies', async () => {
  const events = []
  const f = fixture(next => events.push(next))
  const pending = Promise.withResolvers()
  f.bridge.beginDictation = f.bridge.begin
  let submitted = false
  f.bridge.submit = (id, pcm) => {
    submitted = id === 1 && pcm[0] > 0 && f.track.stops === 1 && f.context.state === 'closed'
    return pending.promise
  }
  await f.start('', null, true)
  f.stop()
  const pcm = new Float32Array(16000).fill(0.1)
  f.node.port.onmessage({ data: { ...summary, pcm } })
  assert.equal(submitted, true)
  assert.ok(pcm.every(value => value === 0))
  f.progress(1, 'transcribing')
  f.cancel()
  pending.resolve({ phase: 'completed', result: { text: 'stale' } })
  await pending.promise
  assert.deepEqual(events.map(e => e.phase), ['requesting', 'recording', 'processing', 'transcribing', 'cancelled'])
  f.released()
})

test('explicit start uses only the chosen microphone and limits meter updates, Stop finalizes once', async () => {
  const f = fixture()
  assert.deepEqual(f.requests, [])
  await f.start('chosen')
  await f.start()
  assert.deepEqual(f.requests, [{ audio: { deviceId: { exact: 'chosen' } }, video: false }])
  assert.equal(f.source.connected, f.analyser)
  assert.equal(f.analyser.connected, f.node)
  assert.equal(f.node.connected, undefined)
  f.tick(100)
  f.tick(10)
  assert.equal(f.meter.length, 2)
  assert.deepEqual(f.meter[0], { level: 0, seconds: 0 })
  assert.ok(f.meter[1].level > 0)
  f.stop()
  f.stop()
  assert.deepEqual(f.node.port.sent, ['finish'])
  assert.equal(f.track.stops, 1)
  assert.equal(f.last().status, 'finalizing')
  f.node.port.onmessage({ data: summary })
  f.cancel()
  assert.equal(f.last().status, 'completed')
  assert.equal(f.last().reason, 'ok')
  assert.equal(f.meter.at(-1).seconds, 1)
  f.released()
})

test('shortcut uses the tested input, one level request at a time and ID-scoped controls', async () => {
  const f = fixture()
  const phases = []
  const levels = []
  const pending = Promise.withResolvers()
  f.bridge.begin = () => assert.fail('shortcut already has its own session')
  f.bridge.acquired = async id => id === 1
  f.bridge.phase = (...args) => { phases.push(args); return true }
  f.bridge.level = (...args) => { levels.push(args); return pending.promise }
  await f.start('tested', 1)
  assert.deepEqual(f.requests, [{ audio: { deviceId: { exact: 'tested' } }, video: false }])
  f.cancelManual()
  f.interrupt(2)
  f.stop(2)
  f.tick(75)
  f.tick(75)
  assert.equal(f.track.stops, 0)
  assert.equal(levels.length, 1)
  assert.equal(levels[0].length, 3)
  assert.ok(levels[0][1] > 0 && levels[0][1] <= 1)
  pending.resolve(true)
  await new Promise(resolve => setImmediate(resolve))
  f.tick(75)
  assert.equal(levels[1][2], 0.225)
  f.stop(1)
  f.stop(1)
  assert.deepEqual(phases, [[1, 'capturing'], [1, 'finalizing']])
  assert.equal(f.track.stops, 1)
  f.node.port.onmessage({ data: summary })
  assert.equal(f.last().shortcut, true)
  f.released()
})

test('input enumeration filters outputs and handles hidden labels without starting capture', async () => {
  const f = fixture()
  f.media.enumerateDevices = async () => [
    { kind: 'audioinput', deviceId: 'default' }, { kind: 'audioinput', deviceId: 'input' },
    { kind: 'audiooutput', deviceId: 'speaker' }, { kind: 'videoinput', deviceId: 'video' },
  ]
  assert.deepEqual(await listInputs(f.media), [{ id: 'input', label: 'Microphone 1' }])
  assert.deepEqual(f.requests, [])
})

for (const [name, reason] of [['NotAllowedError', 'denied'], ['NotFoundError', 'missing'],
  ['NotReadableError', 'unavailable'], ['OverconstrainedError', 'constraints']]) {
  test(name + ' ends authorization and waits for manual retry', async () => {
    const f = fixture()
    f.media.getUserMedia = async () => { throw Object.assign(new Error('private device'), { name }) }
    await f.start()
    assert.equal(f.last().reason, reason)
    assert.equal(f.last().status, 'error')
    assert.doesNotMatch(JSON.stringify(f.last()), /private/)
    if (reason === 'denied') assert.equal(f.last().permission, 'denied')
    assert.deepEqual(f.ends, [1])
    assert.equal(f.timers.size, 0)
  })
}

test('permission cancellation invalidates late streams and prevents overlapping requests', async () => {
  const f = fixture()
  const pending = Promise.withResolvers()
  let calls = 0
  f.media.getUserMedia = () => { calls++; return pending.promise }
  const request = f.start()
  await f.start()
  f.cancel()
  assert.equal(f.last().status, 'cancelled')
  await f.start()
  assert.equal(f.last().reason, 'pending')
  const extra = { stop() { this.stopped = true } }
  pending.resolve({ getTracks: () => [f.track, extra] })
  await request
  assert.equal(calls, 1)
  assert.equal(f.track.stops, 1)
  assert.equal(extra.stopped, true)
  assert.deepEqual(f.ends, [1])
  assert.equal(f.last().reason, 'pending')
})

test('cancel before IPC reply returns its authorization without a device request', async () => {
  const f = fixture()
  const pending = Promise.withResolvers()
  f.bridge.begin = () => pending.promise
  const start = f.start()
  f.cancel()
  pending.resolve(22)
  await start
  assert.deepEqual(f.ends, [22])
  assert.deepEqual(f.requests, [])
})

test('permission timeout stops late input and a preview conflict never opens a microphone', async () => {
  const f = fixture()
  f.bridge.begin = async () => null
  await f.start()
  assert.equal(f.last().reason, 'busy')
  assert.deepEqual(f.requests, [])
  f.bridge.begin = async () => 1
  const pending = Promise.withResolvers()
  f.media.getUserMedia = () => pending.promise
  const start = f.start()
  await Promise.resolve()
  f.tick(10000)
  assert.equal(f.last().reason, 'timeout')
  pending.resolve(f.stream)
  await start
  assert.equal(f.track.stops, 1)
})

test('80 second warning and 90 second stop work without a worklet callback', async () => {
  const f = fixture()
  await f.start()
  assert.deepEqual(f.requests, [{ audio: true, video: false }])
  f.tick(79999)
  assert.ok(!f.last().warning)
  f.tick(1)
  assert.equal(f.last().warning, true)
  f.tick(10000)
  assert.equal(f.last().status, 'finalizing')
  assert.equal(f.track.stops, 1)
  f.tick(1500)
  assert.equal(f.last().reason, 'processing')
  f.released()
})

test('sample cutoff can complete independently of the clock', async () => {
  const f = fixture()
  await f.start()
  f.node.port.onmessage({ data: { ...summary, count: 1440000, clipped: true } })
  assert.equal(f.last().status, 'completed')
  assert.equal(f.last().clipped, true)
  f.released()
})

for (const [name, trigger, reason] of [
  ['unplug', f => f.track.dispatchEvent(new Event('ended')), 'disconnected'],
  ['device change', f => f.media.dispatchEvent(new Event('devicechange')), 'changed'],
  ['muted track', f => f.track.dispatchEvent(new Event('mute')), 'unavailable'],
  ['processor error', f => f.node.onprocessorerror(), 'processing'],
  ['context interruption', f => { f.context.state = 'suspended'; f.context.onstatechange() }, 'processing'],
  ['window hidden', f => f.interrupt(1), 'cancelled'],
  ['cancel', f => f.cancel(), 'cancelled'],
  ['cancel during finalization', f => { f.stop(); f.cancel() }, 'cancelled'],
]) {
  test(name + ' releases resources and ignores late callbacks', async () => {
    const f = fixture()
    await f.start()
    const late = f.node.port.onmessage
    trigger(f)
    late({ data: summary })
    f.stop()
    f.cancel()
    assert.equal(f.last().reason, reason)
    f.released()
  })
}

test('old interrupt and worklet callbacks cannot terminate a restarted capture', async () => {
  const f = fixture()
  await f.start()
  const late = f.node.port.onmessage
  f.cancel()
  f.context.state = 'running'
  await f.start()
  f.interrupt(1)
  late({ data: { ...summary, count: 1440000 } })
  assert.equal(f.last().status, 'capturing')
  f.cancel()
  assert.deepEqual(f.ends, [1, 2])
  assert.equal(f.track.stops, 2)
})

test('AudioContext or module initialization failure releases the input', async () => {
  for (const stage of ['resume', 'module']) {
    const f = fixture()
    const fail = async () => { throw new Error('setup failed') }
    if (stage === 'resume') f.context.resume = fail
    else f.context.audioWorklet.addModule = fail
    await f.start()
    assert.equal(f.last().reason, 'processing')
    assert.equal(f.track.stops, 1)
    assert.equal(f.context.state, 'closed')
    assert.equal(f.timers.size, 0)
  }
})

test('session reducer rejects stale capture events after cancellation and restart', () => {
  const first = reduceSession(initialSession, { type: 'requestAudio' })
  const cancelled = reduceSession(first, { type: 'finishAudio', sessionId: first.sessionId, outcome: 'cancelled' })
  const next = reduceSession(cancelled, { type: 'requestAudio' })
  assert.ok(next.sessionId > first.sessionId)
  assert.equal(reduceSession(next, { type: 'capture', sessionId: first.sessionId }), next)
  assert.equal(reduceSession(next, { type: 'start' }), next)
  assert.equal(reduceSession(next, { type: 'requestAudio' }), next)
  assert.match(microphoneStatus('idle', 'unknown'), /unknown/)
  assert.match(microphoneStatus('error', 'denied'), /denied/)
  assert.match(microphoneStatus('capturing', 'granted'), /active/)
  assert.match(microphoneStatus('completed', 'granted'), /complete/)
})
