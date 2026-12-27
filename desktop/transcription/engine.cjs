const path = require('node:path')
const { speechModels } = require('../../src/core/transcription/catalog.js')

// Planned locations only. No discovery, file checks or execution in 13A.
const root = path.resolve(__dirname, '../../.voxtype-runtime/whisper')
const resources = Object.freeze({ bin: path.join(root, 'bin'), models: path.join(root, 'models') })

/**
 * SpeechEngine adapters are trusted main-side dependencies, never IPC input.
 * getStatus({modelId, signal?}) reports evidence for that specific model.
 * initialize(context) resolves once ready or rejects. Each context contains
 * requestId, sessionId, modelId, language and an AbortSignal.
 * transcribe({...context, pcm, sampleRate, channels}) borrows normalized
 * 16 kHz mono Float32 data and returns a result with matching IDs and text.
 * cancel(context) and dispose() must be idempotent and release borrowed data.
 * The coordinator owns the deadline, validates replies and erases PCM.
 */
function createWhisperAdapter() {
  function unavailable() { throw new Error('engine-unavailable') }
  return Object.freeze({
    getStatus: () => ({ engineInstalled: false }),
    initialize: unavailable,
    transcribe: unavailable,
    cancel() {},
    dispose() {},
  })
}

// Only the trusted adapter can supply verification evidence. A future adapter
// must verify provenance, integrity and compatibility before asserting these.
function readiness(report, modelId) {
  const model = speechModels.find(item => item.id === modelId)
  if (!model) return 'incompatible'
  if (!report || report.error === true) return 'error'
  if (report.engineInstalled !== true) return 'engine-unavailable'
  if (report.modelInstalled !== true) return 'model-unavailable'
  if (report.engineVerified !== true || report.modelVerified !== true) return 'verification-required'
  if (report.modelId !== modelId || report.engine !== model.engine || report.compatible !== true ||
      report.multilingual !== model.multilingual || report.format !== model.expectedFormat) return 'incompatible'
  return report.busy === true ? 'busy' : 'ready'
}

module.exports = { resources, createWhisperAdapter, readiness }
