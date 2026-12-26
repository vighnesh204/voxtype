import { maxSamples, targetRate, validateAudio } from './analysis.js'

const phases = 128

// Causal polyphase low-pass FIR. The short fixed delay keeps chunk boundaries
// continuous without looking ahead or buffering a full native-rate recording.
function makeFilter(rate, taps) {
  const cutoff = 0.45 * Math.min(1, targetRate / rate)
  const coefficients = new Float32Array(phases * taps)
  for (let p = 0; p < phases; p++) {
    let sum = 0
    const base = p * taps
    for (let i = 0; i < taps; i++) {
      const x = i - (taps / 2 - 1) - p / phases
      const angle = 2 * Math.PI * i / (taps - 1)
      const window = 0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle)
      const sinc = x === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x)
      sum += coefficients[base + i] = sinc * window
    }
    for (let i = 0; i < taps; i++) coefficients[base + i] /= sum
  }
  return coefficients
}

export function createAudioBuffer(rate) {
  if (!Number.isInteger(rate) || rate < 8000 || rate > 192000) throw new RangeError('Unsupported sample rate')
  const taps = 48 * Math.ceil(rate / targetRate)
  const filter = rate === targetRate ? null : makeFilter(rate, taps)
  const history = new Float32Array(taps)
  const pcm = new Float32Array(maxSamples)
  let cursor = 0
  let phase = 0
  let count = 0
  let clipped = false
  let invalid = false

  function push(channels) {
    const frames = channels[0]?.length ?? 0
    if (!channels.length || channels.length > 32 || frames > 8192) throw new RangeError('Invalid audio block')
    for (let c = 0; c < channels.length; c++) {
      if (!(channels[c] instanceof Float32Array) || channels[c].length !== frames) throw new TypeError('Invalid channel')
    }
    for (let i = 0; i < frames && count < maxSamples; i++) {
      let mix = 0
      for (let c = 0; c < channels.length; c++) {
        const sample = channels[c][i]
        if (!Number.isFinite(sample)) {
          invalid = true
          continue
        }
        if (Math.abs(sample) >= 1) clipped = true
        mix += Math.max(-1, Math.min(1, sample))
      }
      mix /= channels.length
      if (!filter) {
        pcm[count++] = mix
        continue
      }
      cursor = cursor === 0 ? taps - 1 : cursor - 1
      history[cursor] = mix
      // Integer phase avoids count drift at fractional ratios such as 441/160.
      phase += targetRate
      while (phase >= rate && count < maxSamples) {
        phase -= rate
        const base = Math.floor(phase * phases / targetRate) * taps
        let value = 0
        let index = cursor
        for (let k = 0; k < taps; k++) {
          value += history[index++] * filter[base + k]
          if (index === taps) index = 0
        }
        pcm[count++] = Math.max(-1, Math.min(1, value))
      }
    }
    return count === maxSamples
  }

  return {
    push,
    get samples() { return pcm.subarray(0, count) },
    result() {
      return { outcome: invalid ? 'invalid' : validateAudio(pcm.subarray(0, count)), count, clipped }
    },
    clear() {
      pcm.fill(0, 0, count)
      history.fill(0)
      cursor = phase = count = 0
      invalid = clipped = false
    },
  }
}
