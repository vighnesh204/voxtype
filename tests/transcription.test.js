import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { setImmediate as flush } from 'node:timers/promises'
import { createAudioBuffer } from '../src/core/audio/buffer.js'
import { maxSamples, targetRate } from '../src/core/audio/analysis.js'
import { availability, features } from '../src/core/features.js'
import { defaultModelId, speechModels } from '../src/core/transcription/catalog.js'
import { createWhisperAdapter, resources } from '../desktop/transcription/engine.cjs'
import { createTranscription } from '../desktop/transcription/coordinator.cjs'
import { fakeSpeechEngine } from './fixtures/fakeSpeechEngine.cjs'

const tone = (count = targetRate) => Float32Array.from({ length: count }, (_, i) => 0.25 * Math.sin(i / 6))
const recording = (sessionId = 7, pcm = tone()) => ({ sessionId, pcm, sampleRate: targetRate, channels: 1 })
const create = overrides => createTranscription({ engine: fakeSpeechEngine(overrides) })

test('frozen candidate catalog contains only planned multilingual models with no invented provenance', () => {
  assert.equal(defaultModelId, 'whisper-base')
  assert.deepEqual(speechModels.map(item => item.id), ['whisper-tiny', defaultModelId, 'whisper-small'])
  assert.ok(Object.isFrozen(speechModels))
  for (const model of speechModels) {
    assert.ok(Object.isFrozen(model) && model.multilingual && model.intendedUse && model.name)
    assert.equal(model.engine, 'whisper.cpp')
    assert.equal(model.expectedFormat, 'GGML (.bin)')
    assert.equal(model.installed, false)
    assert.equal(model.verified, false)
    for (const key of ['source', 'version', 'license', 'bytes', 'sha256']) assert.equal(model[key], null)
  }
  assert.equal(availability(features.speechCatalog), 'Available')
  assert.equal(availability(features.transcription), 'Planned')
  for (const dir of ['bin', 'models']) {
    assert.equal(resources[dir], path.resolve(import.meta.dirname, '../.voxtype-runtime/whisper', dir))
  }
})

test('production adapter cannot initialize or transcribe and never discovers resources', async () => {
  const engine = createWhisperAdapter()
  assert.throws(() => engine.initialize(), /engine-unavailable/)
  assert.throws(() => engine.transcribe(), /engine-unavailable/)
  const service = createTranscription()
  assert.equal(await service.getStatus(), 'engine-unavailable')
  const input = recording()
  assert.equal((await service.submit(input)).code, 'engine-unavailable')
  assert.equal(input.pcm.byteLength, 0)
  service.dispose()
})

for (const [issue, code] of [
  [{ modelInstalled: false }, 'model-unavailable'],
  [{ engineVerified: false }, 'verification-required'],
  [{ modelVerified: false }, 'verification-required'],
  [{ modelId: 'whisper-base.en' }, 'incompatible'],
  [{ format: 'other' }, 'incompatible'],
  [{ compatible: false }, 'incompatible'],
  [{ multilingual: false }, 'incompatible'],
  [{ busy: true }, 'busy'],
  [{ error: true }, 'error'],
]) {
  test('readiness blocks initialization for ' + Object.keys(issue)[0], async () => {
    let calls = 0
    const service = create({
      getStatus: ctx => ({ ...fakeSpeechEngine().getStatus(ctx), ...issue }),
      initialize() { calls++ },
    })
    assert.equal(await service.getStatus(), code)
    assert.equal((await service.submit(recording())).code, code)
    assert.equal(calls, 0)
  })
}

test('reject malformed sessions, non-catalog models, commands and unsupported language choices', async () => {
  const service = create()
  for (const patch of [{ sessionId: 0 }, { sessionId: 1.2 }, { sessionId: '1' }, { sessionId: -1 },
    { sessionId: 2 ** 53 }, { path: 'external' }, { command: 'do something' }]) {
    assert.equal((await service.submit({ ...recording(), ...patch })).code, 'invalid-request')
  }
  assert.equal((await service.submit({ ...recording(), modelId: 'whisper-base.en' })).code, 'incompatible')
  assert.equal((await service.submit({ ...recording(), language: 'unsupported' })).code, 'unsupported-language')
  assert.equal(service.getState().phase, 'idle')
})

test('reject unsupported rates, channel layouts, typed arrays and shared or oversized stores', async () => {
  for (const patch of [{ sampleRate: 44100 }, { sampleRate: '16000' }, { channels: 2 },
    { pcm: new Int16Array(5000) }, { pcm: [] }, { pcm: null },
    { pcm: new Float32Array(new SharedArrayBuffer(20000)) },
    { pcm: new Float32Array(new ArrayBuffer(20000, { maxByteLength: 24000 })) },
    { pcm: new Float32Array(maxSamples + 1) },
    { pcm: new Float32Array(maxSamples + 1).subarray(0, 5000) }]) {
    const response = await create().submit({ ...recording(), ...patch })
    assert.equal(response.code, 'invalid-audio')
  }
})

test('scan all samples including bad tails after sufficient signal', async () => {
  for (const bad of [NaN, Infinity, -Infinity, 1.01, -1.01]) {
    const input = recording()
    input.pcm[input.pcm.length - 1] = bad
    assert.equal((await create().submit(input)).code, 'invalid-audio')
    assert.equal(input.pcm.byteLength, 0)
  }
})

test('empty, short and silent PCM stop before consulting the adapter', async () => {
  let calls = 0
  const service = create({ getStatus() { calls++ } })
  for (const [id, pcm, code] of [[1, tone(0), 'empty'], [2, tone(4799), 'short'],
    [3, new Float32Array(4800), 'silent']]) {
    assert.equal((await service.submit(recording(id, pcm))).code, code)
  }
  assert.equal(calls, 0)
})

test('exact 90 second maximum passes and leaves no completed audio or transcript in state', async () => {
  const service = create()
  const input = recording(1, new Float32Array(maxSamples).fill(-1))
  const response = await service.submit(input)
  assert.equal(input.pcm.byteLength, 0)
  assert.deepEqual(response.result, { sessionId: 1, requestId: 1, text: 'VOXTYPE_TEST_ONLY_ENGINE' })
  assert.deepEqual(service.getState(), { phase: 'completed', sessionId: 1, requestId: 1 })
})

test('synthetic Episode 11 PCM view transfers once and typed results retain genuine optional fields', async () => {
  const buffer = createAudioBuffer(16000)
  buffer.push([tone(8000)])
  const input = { ...recording(18, buffer.samples), language: 'hinglish' }
  const fields = { detectedLanguage: 'hi', modelId: defaultModelId, durationMs: 500, processingTimeMs: 23,
    text: '<b>नमस्ते</b>', segments: [{ startMs: 0, endMs: 500, text: 'नमस्ते' }] }
  let borrowed
  let language
  const service = create({
    transcribe(context) {
      borrowed = context.pcm
      language = context.language
      return { sessionId: context.sessionId, requestId: context.requestId, ...fields }
    },
  })
  const outcome = await service.submit(input)
  assert.equal(input.pcm.byteLength, 0)
  assert.equal(language, 'hinglish')
  assert.deepEqual(outcome.result, { sessionId: 18, requestId: 1, ...fields })
  assert.notEqual(outcome.result.segments, fields.segments)
  assert.ok(borrowed.every(sample => sample === 0))
})

test('replies are bounded data with matching IDs and strictly ordered timestamps', async () => {
  const segment = { startMs: 50, endMs: 100, text: 'test' }
  for (const patch of [null, { text: 3 }, { text: 'x'.repeat(16001) }, { text: 'bad\0' },
    { command: 'unsafe' }, { confidence: 1 }, { detectedLanguage: {} }, { processingTimeMs: Infinity },
    { modelId: 'whisper-small' }, { durationMs: 1001 }, { durationMs: -5 }, { segments: [segment, segment] },
    { segments: new Array(451).fill(segment) }, { segments: [null] }, { segments: [ { ...segment, startMs: -1 } ] },
    { segments: [{ ...segment, endMs: 1001 }] }, { segments: [{ ...segment, endMs: 10 }] },
    { segments: [{ ...segment, action: 'unsafe' }] }]) {
    const service = create({ transcribe: () => patch && { requestId: 1, sessionId: 7, text: 'ok', ...patch } })
    const reply = await service.submit(recording())
    assert.equal(reply.code, 'invalid-result')
    assert.equal(reply.result, undefined)
  }
})

test('blank transcription and replies from other sessions never produce preview text', async () => {
  for (const [patch, code] of [[{ text: '  ' }, 'no-speech'], [{ sessionId: 6 }, 'stale-result'],
    [{ requestId: 2 }, 'stale-result']]) {
    const service = create({ transcribe: () => ({ sessionId: 7, requestId: 1, text: 'ok', ...patch }) })
    assert.equal((await service.submit(recording())).code, code)
  }
})

for (const [op, phase] of [['getStatus', 'checking'], ['initialize', 'preparing'], ['transcribe', 'transcribing']]) {
  test('cancel during ' + phase + ' invalidates late replies and permits a new session', async () => {
    const gate = Promise.withResolvers()
    const engine = fakeSpeechEngine()
    const calls = []
    let signal
    let borrowed
    const service = create({
      [op](ctx) {
        if (ctx.sessionId !== 7) return engine[op](ctx)
        signal = ctx.signal
        borrowed = ctx.pcm
        return gate.promise
      },
      cancel: ctx => calls.push(ctx.requestId),
    })
    const first = service.submit(recording())
    assert.equal(service.getState().phase, 'validating')
    await flush()
    assert.equal(service.getState().phase, phase)
    assert.equal(await service.getStatus(), 'busy')
    assert.equal((await service.submit(recording())).code, 'busy')
    assert.equal(service.cancel(7, 2), false)
    assert.equal(service.cancel(8, 1), false)
    assert.equal(service.cancel(7, 1), true)
    assert.equal(service.cancel(7, 1), false)
    assert.equal((await first).phase, 'cancelled')
    assert.ok(signal.aborted)
    if (borrowed) assert.ok(borrowed.every(value => value === 0))
    assert.equal((await service.submit(recording())).code, 'stale-session')
    const next = service.submit(recording(8))
    gate.resolve({ ...engine.getStatus({ modelId: defaultModelId }), sessionId: 7, requestId: 1, text: 'late' })
    assert.equal((await next).result.requestId, 2)
    assert.deepEqual(calls, [1])
    assert.equal(service.getState().sessionId, 8)
  })
}

test('timeout settles even a stalled adapter, erases PCM and ignores a late success', async () => {
  let timer
  let borrowed
  let aborted = false
  const gate = Promise.withResolvers()
  const clock = {
    performance: { now: () => 0 },
    setTimeout(fn, delay) { timer = { fn, delay }; return 1 },
    clearTimeout() { timer = null },
  }
  const engine = fakeSpeechEngine({
    transcribe(ctx) { borrowed = ctx.pcm; return gate.promise },
    cancel(ctx) { aborted = ctx.signal.aborted },
  })
  const service = createTranscription({ clock, engine, timeoutMs: 15 })
  const pending = service.submit(recording())
  await flush()
  assert.equal(timer.delay, 15)
  timer.fn()
  assert.equal((await pending).code, 'timeout')
  assert.ok(aborted && borrowed.every(value => value === 0))
  assert.equal(timer, null)
  gate.resolve({ sessionId: 7, requestId: 1, text: 'late' })
  await flush()
  assert.equal(service.getState().code, 'timeout')
  assert.throws(() => createTranscription({ timeoutMs: 0 }), RangeError)
})

test('a reply after the monotonic deadline fails even before the timeout callback runs', async () => {
  let now = 0
  const clock = { performance: { now: () => now }, setTimeout() {}, clearTimeout() {} }
  const engine = fakeSpeechEngine({
    transcribe(ctx) {
      now = 51
      return fakeSpeechEngine().transcribe(ctx)
    },
  })
  const service = createTranscription({ engine, clock, timeoutMs: 50 })
  assert.equal((await service.submit(recording())).code, 'timeout')
})

test('malformed inputs cannot override the bounded store and adapter detachment fails safely', async () => {
  const spoofed = tone()
  Object.defineProperty(spoofed, 'buffer', { value: new ArrayBuffer(1) })
  assert.equal((await create().submit(recording(1, spoofed))).code, 'invalid-audio')
  const service = create({
    transcribe(ctx) {
      const transferred = structuredClone(ctx.pcm, { transfer: [ctx.pcm.buffer] })
      transferred.fill(0)
      return fakeSpeechEngine().transcribe(ctx)
    },
  })
  const response = await service.submit(recording())
  assert.equal(response.code, 'processing-failed')
  assert.equal(response.result, undefined)
})

test('failures return fixed codes and never leak exception details', async () => {
  for (const [op, code] of [['getStatus', 'error'], ['initialize', 'initialization-failed'],
    ['transcribe', 'processing-failed']]) {
    let audio
    const service = create({
      async [op](ctx) { audio = ctx.pcm; throw new Error('private local details') },
      cancel() { throw new Error('cleanup details') },
    })
    const response = await service.submit(recording())
    assert.deepEqual(response, { phase: 'error', code, sessionId: 7, requestId: 1 })
    if (audio) assert.ok(audio.every(sample => sample === 0))
  }
})

test('shutdown during inference releases once and refuses further submissions', async () => {
  let releases = 0
  let borrowed
  const service = create({
    transcribe({ pcm }) { borrowed = pcm; return new Promise(() => {}) },
    dispose() { releases++ },
  })
  const pending = service.submit(recording())
  await flush()
  service.dispose()
  service.dispose()
  assert.equal((await pending).code, 'cancelled')
  assert.equal(releases, 1)
  assert.ok(borrowed.every(value => value === 0))
  assert.equal((await service.submit(recording(8))).code, 'shutdown')
})
