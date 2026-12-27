import assert from 'node:assert/strict'
import test from 'node:test'
import { createAudioBuffer } from '../src/core/audio/buffer.js'
import { levels, smoothLevel, validateAudio, maxSamples } from '../src/core/audio/analysis.js'

function tone(rate, frequency) {
  return Float32Array.from({ length: rate }, (_, i) => 0.6 * Math.sin(2 * Math.PI * frequency * i / rate))
}

function convert(input, size) {
  const buffer = createAudioBuffer(input.length)
  for (let offset = 0; offset < input.length; offset += size) {
    buffer.push([input.subarray(offset, offset + size)])
  }
  return buffer.samples
}

test('RMS, peak and smoothing are finite and bounded, including empty and invalid input', () => {
  assert.deepEqual(levels([]), { rms: 0, peak: 0 })
  assert.deepEqual(levels([-0.5, 0.5]), { rms: 0.5, peak: 0.5 })
  assert.deepEqual(levels([NaN, Infinity, -Infinity, -2]), { rms: 0.5, peak: 1 })
  const rising = smoothLevel(0, 0.8)
  assert.ok(rising > 0 && rising < 1)
  assert.ok(smoothLevel(rising, 0) < rising)
})

test('validation distinguishes empty, short, silent and sustained energy at a configurable threshold', () => {
  assert.equal(validateAudio(new Float32Array(0)), 'empty')
  assert.equal(validateAudio(new Float32Array(100).fill(1)), 'short')
  const samples = new Float32Array(16000)
  assert.equal(validateAudio(samples), 'silent')
  samples[999] = 1
  assert.equal(validateAudio(samples), 'silent')
  samples.fill(0.005)
  assert.equal(validateAudio(samples), 'silent')
  assert.equal(validateAudio(samples, 0.003), 'ok')
})

test('mono mixing clips safely, flags invalid data and erases the used region', () => {
  const buffer = createAudioBuffer(16000)
  buffer.push([Float32Array.of(1, 0.5, NaN, Infinity), Float32Array.of(-1, 0, 0, 2)])
  assert.deepEqual([...buffer.samples], [0, 0.25, 0, 0.5])
  assert.deepEqual(buffer.result(), { outcome: 'invalid', count: 4, clipped: true })
  const previous = buffer.samples
  buffer.clear()
  assert.deepEqual([...previous], [0, 0, 0, 0])
  assert.equal(buffer.samples.length, 0)
})

for (const rate of [44100, 48000]) {
  test(rate + ' Hz produces exactly 16000 samples independent of chunk boundaries', () => {
    const input = tone(rate, 1000)
    const output = convert(input, 128)
    assert.equal(output.length, 16000)
    assert.deepEqual(output, convert(input, 337))
    const rms = levels(output.subarray(200)).rms
    assert.ok(Math.abs(rms - 0.6 / Math.sqrt(2)) < 0.002)
  })

  test(rate + ' Hz preserves passband energy and rejects a 12 kHz alias below -60 dB', () => {
    const low = levels(convert(tone(rate, 4200), 128).subarray(200)).rms
    const high = levels(convert(tone(rate, 12000), 128).subarray(200)).rms
    assert.ok(low > 0.41)
    assert.ok(high / low < 0.001)
  })
}

test('fixed PCM capacity and bounded input blocks hold across the cutoff', () => {
  const buffer = createAudioBuffer(16000)
  const block = new Float32Array(4096)
  for (let i = 0; i < 351; i++) assert.equal(buffer.push([block]), false)
  assert.equal(buffer.push([block]), true)
  assert.equal(buffer.samples.length, 1440000)
  assert.equal(buffer.samples.byteLength, maxSamples * 4)
  assert.equal(buffer.push([block]), true)
  assert.equal(buffer.samples.length, maxSamples)
  assert.throws(() => buffer.push([new Float32Array(8193)]))
  assert.throws(() => buffer.push([block, block.subarray(1)]))
  assert.throws(() => createAudioBuffer(NaN))
  assert.throws(() => createAudioBuffer(999999))
})

test('worklet sends only a summary after finish and sends nothing on cancellation', async t => {
  let Processor
  const sent = []
  class FakeProcessor {
    port = { postMessage: value => sent.push(value), close() {} }
  }
  Object.assign(globalThis, {
    AudioWorkletProcessor: FakeProcessor, sampleRate: 48000,
    registerProcessor: (name, processor) => {
      assert.equal(name, 'voxtype-capture')
      Processor = processor
    },
  })
  t.after(() => {
    for (const key of ['AudioWorkletProcessor', 'sampleRate', 'registerProcessor']) delete globalThis[key]
  })
  await import('../src/renderer/audio/capture.worklet.js')
  const node = new Processor()
  const input = tone(48000, 440)
  for (let i = 0; i < input.length; i += 128) node.process([[input.subarray(i, i + 128)]])
  assert.deepEqual(sent, [])
  node.port.onmessage({ data: 'finish' })
  assert.deepEqual(sent, [{ outcome: 'ok', count: 16000, clipped: false }])
  assert.equal(node.buffer, null)
  assert.equal(node.process([]), false)
  const cancelled = new Processor()
  cancelled.port.onmessage({ data: 'discard' })
  assert.equal(sent.length, 1)
  assert.equal(cancelled.buffer, null)
  const dictation = new Processor({ processorOptions: { dictation: true } })
  for (let i = 0; i < input.length; i += 128) dictation.process([[input.subarray(i, i + 128)]])
  dictation.port.onmessage({ data: 'finish' })
  assert.equal(sent[1].pcm.length, 16000)
  assert.ok(sent[1].pcm.some(value => value !== 0))
  assert.equal(dictation.buffer, null)
})
