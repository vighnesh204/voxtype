const { resources, inspectRuntime, approvedInventory } = require('./runtime.cjs')
const { speechModels } = require('../../src/core/transcription/catalog.js')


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
  if (approvedInventory) {
    return require('./cli.cjs').createCli(inspectRuntime, require('node:child_process').spawn)
  }
  function unavailable() { throw new Error('engine-unavailable') }
  return Object.freeze({
    getStatus: () => ({ engineInstalled: false }),
    initialize: unavailable,
    transcribe: unavailable,
    cancel() {},
    dispose() {},
  })
}

// Only the trusted adapter can supply verification evidence.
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
