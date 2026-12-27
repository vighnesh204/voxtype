const { types } = require('node:util')
const { targetRate, maxSamples, validateAudio } = require('../../src/core/audio/analysis.js')
const { defaultModelId, inputLanguages, speechModels } = require('../../src/core/transcription/catalog.js')

function plainRecord(value, keys) {
  if (!value || typeof value !== 'object' || types.isProxy(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) return false
  return Reflect.ownKeys(value).every(key => keys.includes(key) &&
    Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'))
}

function parseRequest(input) {
  if (!plainRecord(input, ['sessionId', 'modelId', 'language', 'pcm', 'sampleRate', 'channels']) ||
      !Number.isSafeInteger(input.sessionId) || input.sessionId < 1) return { code: 'invalid-request' }
  const { sessionId, modelId = defaultModelId, language = 'auto' } = input
  if (!inputLanguages.includes(language)) return { code: 'unsupported-language' }
  if (!speechModels.some(model => model.id === modelId)) return { code: 'incompatible' }
  return { sessionId, modelId, language }
}

// Transfer exclusive ownership of a fixed, bounded backing store. The worklet's
// used view can be shorter than its allocation. Never clone the sample data.
function takeAudio({ pcm, sampleRate, channels }) {
  if (sampleRate !== targetRate || channels !== 1 || !types.isFloat32Array(pcm) ||
      Object.getPrototypeOf(pcm) !== Float32Array.prototype ||
      Object.hasOwn(pcm, 'buffer') || Object.hasOwn(pcm, 'length') ||
      !types.isArrayBuffer(pcm.buffer) || Object.getPrototypeOf(pcm.buffer) !== ArrayBuffer.prototype ||
      Object.hasOwn(pcm.buffer, 'byteLength') || Object.hasOwn(pcm.buffer, 'resizable') ||
      pcm.buffer.resizable || pcm.buffer.detached ||
      pcm.buffer.byteLength > maxSamples * Float32Array.BYTES_PER_ELEMENT ||
      pcm.length > maxSamples) return null
  return structuredClone(pcm, { transfer: [pcm.buffer] })
}

function audioError(pcm) {
  if (!pcm) return 'invalid-audio'
  for (let i = 0; i < pcm.length; i++) {
    if (!Number.isFinite(pcm[i]) || Math.abs(pcm[i]) > 1) return 'invalid-audio'
  }
  const outcome = validateAudio(pcm)
  return outcome === 'ok' ? null : outcome
}

const fields = ['requestId', 'sessionId', 'modelId', 'text', 'detectedLanguage',
  'durationMs', 'processingTimeMs', 'segments']
const invalid = Object.freeze({ code: 'invalid-result' })
const milliseconds = value => Number.isSafeInteger(value) && value >= 0
const validText = value => typeof value === 'string' && value.length <= 16000 && value.isWellFormed() &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)

function normalizeResult(raw, context, audioMs) {
  if (!plainRecord(raw, fields)) return invalid
  if (raw.requestId !== context.requestId || raw.sessionId !== context.sessionId) return { code: 'stale-result' }
  if (!validText(raw.text)) return invalid
  if ('modelId' in raw && raw.modelId !== context.modelId) return invalid
  if ('detectedLanguage' in raw && (typeof raw.detectedLanguage !== 'string' ||
      !/^[a-z]{2,3}(-[a-zA-Z]{2,8})?$/.test(raw.detectedLanguage))) return invalid
  if ('durationMs' in raw && (!milliseconds(raw.durationMs) || raw.durationMs > audioMs)) return invalid
  if ('processingTimeMs' in raw && !milliseconds(raw.processingTimeMs)) return invalid

  const result = { requestId: context.requestId, sessionId: context.sessionId, text: raw.text }
  for (const key of ['detectedLanguage', 'modelId', 'durationMs', 'processingTimeMs']) {
    if (Object.hasOwn(raw, key)) result[key] = raw[key]
  }
  if ('segments' in raw) {
    if (types.isProxy(raw.segments) || !Array.isArray(raw.segments) || raw.segments.length > 450) return invalid
    let lastEnd = 0
    let characters = 0
    result.segments = []
    for (let i = 0; i < raw.segments.length; i++) {
      const segment = Object.getOwnPropertyDescriptor(raw.segments, i)?.value
      if (!plainRecord(segment, ['startMs', 'endMs', 'text'])) return invalid
      const { startMs, endMs, text } = segment
      if (!milliseconds(startMs) || !milliseconds(endMs) || startMs < lastEnd ||
          endMs <= startMs || endMs > (result.durationMs ?? audioMs) ||
          !validText(text) || !text.trim() || (characters += text.length) > 16000) return invalid
      result.segments.push({ startMs, endMs, text })
      lastEnd = endMs
    }
  }
  return result.text.trim() ? { result } : { code: 'no-speech' }
}

module.exports = { parseRequest, takeAudio, audioError, normalizeResult }
