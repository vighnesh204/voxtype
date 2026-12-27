// Synthetic adapter exclusively for node --test.
function fakeSpeechEngine(overrides = {}) {
  return {
    getStatus({ modelId }) {
      return {
        engine: 'whisper.cpp', modelId, format: 'GGML (.bin)', multilingual: true,
        engineInstalled: true, engineVerified: true, modelInstalled: true, modelVerified: true,
        compatible: true,
      }
    },
    initialize() {},
    transcribe({ requestId, sessionId }) {
      return { requestId, sessionId, text: 'VOXTYPE_TEST_ONLY_ENGINE' }
    },
    cancel() {},
    dispose() {},
    ...overrides,
  }
}

module.exports = { fakeSpeechEngine }
