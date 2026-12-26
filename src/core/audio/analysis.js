export const targetRate = 16000
export const limitSeconds = 90
export const warningSeconds = 80
export const maxSamples = targetRate * limitSeconds

export function levels(samples) {
  let energy = 0
  let peak = 0
  for (let i = 0; i < samples.length; i++) {
    const value = Number.isFinite(samples[i]) ? Math.min(1, Math.abs(samples[i])) : 0
    energy += value * value
    peak = Math.max(peak, value)
  }
  return { rms: samples.length ? Math.sqrt(energy / samples.length) : 0, peak }
}

export function smoothLevel(previous, rms) {
  const next = Math.min(1, rms * 6)
  return previous + (next - previous) * (next > previous ? 0.55 : 0.22)
}

export function validateAudio(samples, threshold = 0.01) {
  if (!samples.length) return 'empty'
  if (samples.length < targetRate * 0.3) return 'short'
  // Require at least 60 ms of energy across 20 ms windows. This detects
  // signal, including sufficiently loud noise, without inferring speech.
  const windowSize = targetRate / 50
  let audible = 0
  for (let end = windowSize; end <= samples.length; end += windowSize) {
    if (levels(samples.subarray(end - windowSize, end)).rms >= threshold && ++audible >= 3) return 'ok'
  }
  return 'silent'
}
