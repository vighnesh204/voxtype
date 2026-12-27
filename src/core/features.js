import { speechModels } from './transcription/catalog.js'

// Static capabilities of this build. A preview describes the UI only.
const available = Object.freeze({ implementation: 'implemented', runtime: 'ready' })
const preview = Object.freeze({ implementation: 'preview' })
const planned = Object.freeze({ implementation: 'planned' })
const plannedWithModel = Object.freeze({ implementation: 'planned', model: 'missing', runtime: 'unavailable' })

export const features = Object.freeze({
  navigation: available,
  onboarding: available,
  preferences: available,
  themes: available,
  languageSelection: available,
  writingSelection: available,
  widget: available,
  widgetPreview: preview,
  voiceStates: preview,
  dictionary: available,
  vocabularyMatching: available,
  dictionaryPlayground: available,
  automaticCorrection: planned,
  projectScanning: planned,
  writingExamples: preview,
  formatting: available,
  developerFormatting: available,
  formattingPlayground: available,
  shortcuts: available,
  sessionActivation: available,
  shortcutRecording: Object.freeze({ implementation: 'implemented', runtime: 'unknown' }),
  microphoneTest: available,
  recording: Object.freeze({ implementation: 'implemented', runtime: 'unknown' }),
  speechCatalog: available,
  transcription: Object.freeze({
    implementation: 'planned', runtime: 'unavailable',
    model: speechModels.some(model => model.installed && model.verified) ? 'installed' : 'missing',
  }),
  insertion: planned,
  rewriting: plannedWithModel,
  modelManagement: planned,
  history: planned,
})

// Installing a model alone cannot turn an unfinished feature into a live one.
export function availability(feature) {
  if (feature?.implementation === 'preview') return 'Preview'
  if (feature?.implementation === 'planned') return 'Planned'
  if (feature?.implementation !== 'implemented') return 'Unavailable'
  if (feature.model === 'missing') return 'Model required'
  if (feature.model !== undefined && feature.model !== 'installed') return 'Unavailable'
  return feature.runtime === 'ready' ? 'Available' : 'Unavailable'
}

export function microphoneStatus(phase, permission) {
  if (phase === 'capturing') return 'Microphone active'
  if (phase === 'requesting') return 'Requesting microphone access'
  if (phase === 'finalizing') return 'Checking audio'
  if (phase === 'completed') return 'Audio test complete'
  if (permission === 'denied') return 'Microphone permission denied'
  return permission === 'unknown' ? 'Microphone off · Permission unknown' : 'Microphone off'
}

export function shortcutRegistration(status) {
  if (status?.registering) return 'Registering'
  if (status?.registered) return 'Active'
  if (status?.error === 'conflict') return 'Shortcut unavailable'
  if (status?.error === 'failed' || status?.enabled) return 'Registration failed'
  return 'Disabled'
}

export const dictationStatus = [features.recording, features.transcription, features.insertion]
  .every(feature => availability(feature) === 'Available') ? 'Available' : 'Unavailable'

export const speechModelStatus = features.transcription.model === 'installed'
  ? 'Speech model installed' : 'No model installed'
