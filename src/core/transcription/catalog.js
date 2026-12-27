// Public planning data only. A catalog entry never grants permission to execute.
export const defaultModelId = 'whisper-base'
export const inputLanguages = Object.freeze(['auto', 'english', 'hindi', 'hinglish'])

function candidate(id, name, intendedUse) {
  return Object.freeze({
    id, name, intendedUse, multilingual: true,
    engine: 'whisper.cpp', expectedFormat: 'GGML (.bin)',
    installed: false, verified: false,
    source: null, license: null, version: null, bytes: null, sha256: null,
  })
}

export const speechModels = Object.freeze([
  candidate('whisper-tiny', 'Whisper Tiny', 'Candidate for devices with limited resources.'),
  candidate(defaultModelId, 'Whisper Base', 'Proposed default for everyday dictation.'),
  candidate('whisper-small', 'Whisper Small', 'Candidate for comparison on more capable devices.'),
])

export const speechReadiness = Object.freeze([
  'engine-unavailable', 'model-unavailable', 'verification-required',
  'incompatible', 'ready', 'busy', 'error',
])
