const { Worker } = require('node:worker_threads')
const { targetRate } = require('../../src/core/audio/analysis.js')

const modelId = 'whisper-tiny'

// A short-lived worker keeps dictionary indexing and formatting off both UI threads.
function review(data, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve('./format-worker.cjs'), { workerData: data })
    const timer = setTimeout(fail, 10000)
    let done = false
    function finish(value) {
      if (done) return
      done = true
      clearTimeout(timer)
      signal.removeEventListener('abort', fail)
      worker.terminate().catch(() => {})
      if (value) resolve(value)
      else reject(Error('formatting'))
    }
    function fail() { finish(null) }
    worker.once('message', finish)
    worker.once('error', fail)
    worker.once('exit', fail)
    signal.addEventListener('abort', fail, { once: true })
    if (signal.aborted) fail()
  })
}

function createDictation({ transcription, snapshot, vocabulary, progress }) {
  async function prepare() {
    const preferences = snapshot()
    if (!preferences?.onboarding.completed || preferences.writing.mode === 'professional' ||
        await transcription.getStatus() !== 'ready') return null
    const options = { mode: preferences.writing.mode, rules: preferences.formatting, developer: preferences.developer }
    let entries = []
    if (options.rules.dictionary) {
      try { entries = await vocabulary() } catch { entries = null }
    }
    return { language: preferences.language.input, options, entries }
  }

  async function submit(sessionId, pcm, settings, signal) {
    const cancelled = { phase: 'cancelled' }
    if (signal.aborted) return cancelled
    function cancel() {
      const state = transcription.getState()
      if (state.sessionId === sessionId) transcription.cancel(sessionId, state.requestId)
    }
    signal.addEventListener('abort', cancel, { once: true })
    try {
      const response = await transcription.submit({
        pcm, sampleRate: targetRate, channels: 1, sessionId, modelId, language: settings.language,
      })
      if (signal.aborted) return cancelled
      if (response.phase !== 'completed') return { phase: response.phase, code: response.code }
      const text = response.result.text
      const { options, entries } = settings
      progress(sessionId, 'formatting')
      let formatted
      try { formatted = await review({ text, options, entries }, signal) } catch {
        formatted = { formattedText: text, warnings: ['Formatting unavailable. Original retained.'] }
      }
      if (signal.aborted) return cancelled
      return { phase: 'completed', result: { text, mode: options.mode, ...formatted } }
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  }
  return { prepare, submit }
}

module.exports = { createDictation, modelId }
