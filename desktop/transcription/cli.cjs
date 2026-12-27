const path = require('node:path')
const { targetRate, maxSamples } = require('../../src/core/audio/analysis.js')
const { resources, tiny } = require('./runtime.cjs')

function wav16(pcm) {
  if (!(pcm instanceof Float32Array) || !pcm.length || pcm.length > maxSamples) throw Error('invalid-audio')
  const bytes = pcm.length * 2
  const wav = Buffer.alloc(44 + bytes)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(bytes + 36, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(targetRate, 24)
  wav.writeUInt32LE(targetRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(bytes, 40)
  for (let i = 0; i < pcm.length; i++) {
    const sample = pcm[i]
    if (!Number.isFinite(sample) || Math.abs(sample) > 1) {
      wav.fill(0)
      throw Error('invalid-audio')
    }
    wav.writeInt16LE(Math.round(sample * (sample < 0 ? 32768 : 32767)), 44 + 2 * i)
  }
  return wav
}

const languages = { auto: 'auto', english: 'en', hindi: 'hi', hinglish: 'auto' }

// One short-lived process. The coordinator supplies the deadline and AbortSignal.
// Only main can construct this dependency. Tests inject in-memory streams.
function createCli(inspect, launch) {
  let active
  let disposed = false
  let prepared
  async function getStatus() {
    if (disposed) return { error: true }
    return { ...await inspect(), busy: Boolean(active) }
  }
  async function initialize(context) {
    const { readiness } = require('./engine.cjs')
    const report = await getStatus()
    if (context.signal.aborted || disposed || context.modelId !== 'whisper-tiny' ||
        readiness(report, context.modelId) !== 'ready') throw Error('unavailable')
    prepared = context.signal
  }
  async function transcribe({ requestId, sessionId, modelId, language, signal, pcm, sampleRate, channels }) {
    if (disposed || active || !signal || signal !== prepared || signal.aborted || modelId !== 'whisper-tiny' ||
        typeof language !== 'string' ||
        sampleRate !== targetRate || channels !== 1 || !Object.hasOwn(languages, language)) throw Error('unavailable')
    prepared = undefined
    const wav = wav16(pcm)
    const args = ['--model', path.join(resources.models, tiny.name), '--threads', '2', '--no-gpu',
      '--language', languages[language], '--no-prints', '--no-timestamps', '--file', '-', '--output-file', 'private']
    return new Promise((resolve, reject) => {
      let child
      try {
        child = launch(path.join(resources.bin, 'whisper-cli.exe'), args, {
          cwd: resources.bin, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
        })
      } catch {
        wav.fill(0)
        reject(Error('launch'))
        return
      }
      const decoder = new TextDecoder('utf-8', { fatal: true })
      let text = ''
      let bytes = 0
      let failed = false
      function stop() {
        if (failed) return
        failed = true
        text = ''
        wav.fill(0)
        child.stdin?.destroy()
        try { child.kill() } catch { /* Keep busy until close. */ }
        reject(Error('processing-failed'))
      }
      active = { signal, stop }
      signal.addEventListener('abort', stop, { once: true })
      child.on('error', stop)
      child.once('close', (code, reason) => {
        signal.removeEventListener('abort', stop)
        active = null
        wav.fill(0)
        if (failed) return
        try {
          if (code !== 0 || reason || signal.aborted) throw Error()
          text += decoder.decode()
          if (text.length > 16000) throw Error()
          resolve({ requestId, sessionId, modelId, text: text.replace(/\r?\n$/, '') })
        } catch { reject(Error('processing-failed')) }
      })
      if (!child.stdin || !child.stdout || !child.stderr) return stop()
      for (const stream of [child.stdin, child.stdout, child.stderr]) stream.on('error', stop)
      child.stderr.resume()
      child.stdout.on('data', chunk => {
        if (failed) return
        try {
          if ((bytes += chunk.length) > 64000) return stop()
          text += decoder.decode(chunk, { stream: true })
          if (text.length > 16000) stop()
        } catch { stop() }
      })
      try { child.stdin.end(wav, () => wav.fill(0)) } catch { stop() }
    })
  }
  function cancel({ signal }) {
    if (prepared === signal) prepared = undefined
    if (active?.signal === signal) active?.stop()
  }
  function dispose() {
    disposed = true
    prepared = undefined
    active?.stop()
  }
  return { getStatus, initialize, transcribe, cancel, dispose }
}

module.exports = { createCli, wav16 }
