import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { setImmediate as flush } from 'node:timers/promises'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createCli, wav16 } from '../desktop/transcription/cli.cjs'
import { inspectRuntime, verifyDirectory, resources } from '../desktop/transcription/runtime.cjs'
import { createTranscription } from '../desktop/transcription/coordinator.cjs'
import { createDictation, modelId } from '../desktop/transcription/dictation.cjs'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { fakeSpeechEngine } from './fixtures/fakeSpeechEngine.cjs'

const tone = () => Float32Array.from({ length: 16000 }, (_, i) => 0.2 * Math.sin(i / 8))
const request = sessionId => ({ sessionId, modelId, language: 'hindi', pcm: tone(), sampleRate: 16000, channels: 1 })
const verified = () => fakeSpeechEngine().getStatus({ modelId })

function pipes(inspect = verified, timeoutMs = 30000) {
  const children = []
  const engine = createCli(inspect, (file, args, options) => {
    const child = Object.assign(new EventEmitter(), {
      file, args, options, killed: false, stdout: new PassThrough(), stderr: new PassThrough(),
      stdin: new Writable({ write(chunk, encoding, done) { child.wav = chunk; done() } }),
      kill() { child.killed = true; queueMicrotask(() => child.emit('close', null, 'SIGTERM')) },
    })
    children.push(child)
    return child
  })
  return { children, transcription: createTranscription({ engine, timeoutMs, modelId }) }
}

test('unapproved production resources remain locked', async () => {
  assert.deepEqual(await inspectRuntime(), { engineInstalled: false })
  assert.equal(await createTranscription({ modelId }).getStatus(), 'engine-unavailable')
})

test('inventory verification rejects altered, extra, linked and escaped files', async t => {
  const dir = await fs.mkdtemp(path.resolve(import.meta.dirname, '..', '.voxtype-test-'))
  const file = path.join(dir, 'tiny.bin')
  const extra = path.join(dir, 'extra')
  t.after(async () => {
    await fs.unlink(extra).catch(() => {})
    await fs.unlink(file)
    await fs.rmdir(dir)
  })
  const item = { name: 'tiny.bin', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }
  await fs.writeFile(file, 'abc')
  assert.equal(await verifyDirectory(dir, [item]), true)
  assert.equal(await verifyDirectory(dir, [{ ...item, name: '../tiny.bin' }]), false)
  assert.equal(await verifyDirectory(dir, [{ ...item, bytes: 4 }]), false)
  await fs.writeFile(file, 'abd')
  assert.equal(await verifyDirectory(dir, [item]), false)
  await fs.link(file, extra)
  assert.equal(await verifyDirectory(dir, [item]), false)
  await assert.rejects(verifyDirectory(dir, [item, { ...item, name: 'extra' }]), /unsafe/)
})

test('mono WAV encoding uses little-endian signed PCM and exact duration sizes', () => {
  const data = wav16(Float32Array.of(-1, 0, 1))
  assert.equal(data.toString('ascii', 0, 4), 'RIFF')
  assert.equal(data.toString('ascii', 8, 12), 'WAVE')
  assert.equal(data.readUInt32LE(24), 16000)
  assert.equal(data.readUInt16LE(22), 1)
  assert.equal(data.readUInt16LE(34), 16)
  assert.deepEqual([44, 46, 48].map(i => data.readInt16LE(i)), [-32768, 0, 32767])
  for (const seconds of [3, 5, 10, 30]) {
    const wav = wav16(new Float32Array(16000 * seconds))
    assert.equal(wav.length, 44 + seconds * 32000)
    assert.equal(wav.readUInt32LE(40), wav.length - 44)
  }
  for (const sample of [NaN, Infinity, -1.5]) assert.throws(() => wav16(Float32Array.of(sample)))
})

for (const [patch, code] of [
  [{ modelInstalled: false }, 'model-unavailable'], [{ modelVerified: false }, 'verification-required'],
  [{ engineVerified: false }, 'verification-required'], [{ compatible: false }, 'incompatible'],
]) {
  test('no launch when readiness fails for ' + Object.keys(patch)[0], async () => {
    const f = pipes(() => ({ ...verified(), ...patch }))
    assert.equal((await f.transcription.submit(request(1))).code, code)
    assert.equal(f.children.length, 0)
  })
}

test('CLI uses fixed CPU arguments and isolated pipes, handles split Hindi UTF-8 and zeros WAV', async () => {
  const f = pipes()
  const input = request(1)
  const pending = f.transcription.submit(input)
  await flush()
  const [child] = f.children
  assert.equal(child.file, path.join(resources.bin, 'whisper-cli.exe'))
  assert.equal(child.options.shell, false)
  assert.equal(child.options.windowsHide, true)
  assert.deepEqual(child.options.stdio, ['pipe', 'pipe', 'pipe'])
  assert.deepEqual(child.args, ['--model', path.join(resources.models, 'ggml-tiny-q5_1.bin'),
    '--threads', '2', '--no-gpu', '--language', 'hi', '--no-prints', '--no-timestamps', '--file', '-', '--output-file', 'private'])
  child.stderr.write('diagnostic')
  for (const byte of Buffer.from('नहीं deploy\n')) child.stdout.write(Buffer.from([byte]))
  child.emit('close', 0, null)
  assert.equal((await pending).result.text, 'नहीं deploy')
  assert.equal(input.pcm.byteLength, 0)
  assert.ok(child.wav.every(byte => byte === 0))
})

for (const [name, bytes, exit, code] of [
  ['bad UTF-8', Buffer.from([255]), 0, 'processing-failed'],
  ['incomplete UTF-8', Buffer.from([224]), 0, 'processing-failed'],
  ['oversize', Buffer.alloc(64001), 0, 'processing-failed'],
  ['empty', Buffer.from('  '), 0, 'no-speech'],
  ['crash', Buffer.from('partial'), 1, 'processing-failed'],
]) {
  test('private pipe handles ' + name + ' without partial results', async () => {
    const f = pipes()
    const pending = f.transcription.submit(request(1))
    await flush()
    const child = f.children[0]
    child.stdout.write(bytes)
    child.emit('close', exit, null)
    const response = await pending
    assert.equal(response.code, code)
    assert.equal(response.result, undefined)
    assert.equal(await f.transcription.getStatus(), 'ready')
  })
}

test('cancellation kills only the active child, rejects duplicates and ignores late output', async () => {
  const f = pipes()
  const pending = f.transcription.submit(request(1))
  await flush()
  assert.equal((await f.transcription.submit(request(2))).code, 'busy')
  assert.equal(f.transcription.cancel(1, 1), true)
  assert.equal((await pending).phase, 'cancelled')
  assert.equal(f.children[0].killed, true)
  f.children[0].stdout.write('late')
  assert.equal((await f.transcription.submit(request(1))).code, 'stale-session')
  assert.equal(f.children.length, 1)
})

test('deadline terminates a simulated stalled child', async () => {
  const f = pipes(verified, 150)
  const reply = await f.transcription.submit(request(1))
  assert.equal(reply.code, 'timeout')
  assert.equal(f.children[0].killed, true)
})

function pipeline(mode, text) {
  const preferences = createDefaults()
  preferences.onboarding = { completed: true, currentStep: 3 }
  preferences.writing.mode = mode
  preferences.language.input = 'hinglish'
  const phases = []
  const progress = (id, phase) => phases.push(phase)
  const engine = fakeSpeechEngine({
    transcribe({ requestId, sessionId, language }) {
      assert.equal(language, 'hinglish')
      return { requestId, sessionId, text }
    },
  })
  const transcription = createTranscription({ engine, progress, modelId })
  const service = createDictation({
    transcription, progress, snapshot: () => structuredClone(preferences),
    vocabulary: async () => [
      { phrase: 'vox type', replacement: 'VoxType', enabled: true },
      { phrase: 'VoxType', replacement: 'twice', enabled: true },
    ],
  })
  return { service, preferences, phases, transcription }
}

for (const [mode, text, expected] of [
  ['developer', 'vox type use effect, deploy mat karna', 'VoxType useEffect, deploy mat karna'],
  ['natural', 'vox type   use effect', 'VoxType use effect'],
  ['clean', 'um i i use vox type', 'I use VoxType.'],
  ['clean', 'do not deploy ₹15,000 to /api/user at 5 PM', 'Do not deploy ₹15,000 to /api/user at 5 PM.'],
  ['natural', 'a'.repeat(4001), 'a'.repeat(4001)],
]) {
  test('synthetic recognition to actual formatting worker ' + mode + ' ' + text.length, async () => {
    const { service, preferences, phases, transcription } = pipeline(mode, text)
    const settings = await service.prepare()
    preferences.writing.mode = 'professional'
    const pcm = tone()
    const reply = await service.submit(1, pcm, settings, new AbortController().signal)
    assert.deepEqual(phases, ['transcribing', 'formatting'])
    assert.equal(reply.result.text, text)
    assert.equal(reply.result.mode, mode)
    assert.equal(reply.result.formattedText, expected)
    assert.equal(reply.result.warnings.length, text.length > 4000 ? 1 : 0)
    assert.equal(pcm.byteLength, 0)
    assert.equal(transcription.getState().result, undefined)
  })
}

test('Professional and cancelled processing cannot produce a preview', async () => {
  const { service, preferences } = pipeline('professional', 'private')
  assert.equal(await service.prepare(), null)
  preferences.writing.mode = 'natural'
  const settings = await service.prepare()
  const controller = new AbortController()
  const pending = service.submit(1, tone(), settings, controller.signal)
  controller.abort()
  assert.deepEqual(await pending, { phase: 'cancelled' })
})
