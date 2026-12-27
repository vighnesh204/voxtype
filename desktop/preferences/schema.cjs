const { createDefaults } = require('./defaults.cjs')
const { defaultShortcut, validShortcut } = require('../../src/core/shortcuts.js')

class PreferenceError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

const editable = {
  developer: Object.fromEntries(Object.keys(createDefaults().developer).map(key => [key, [true, false]])),
  formatting: Object.fromEntries(Object.keys(createDefaults().formatting).map(key => [key, [true, false]])),
  appearance: { theme: ['system', 'light', 'dark'], sidebarCollapsed: [true, false] },
  language: {
    input: ['auto', 'english', 'hindi', 'hinglish'],
    output: ['preserve', 'english', 'hindi', 'roman-hinglish'],
  },
  writing: { mode: ['natural', 'clean', 'professional', 'developer'] },
}

function exactKeys(value, keys) {
  return value !== null && typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key))
}

function validatePreferences(value) {
  const defaults = createDefaults()
  if (Number.isInteger(value?.schemaVersion) && value.schemaVersion > defaults.schemaVersion) {
    throw new PreferenceError('unsupported')
  }
  if (!exactKeys(value, Object.keys(defaults)) || value.schemaVersion !== defaults.schemaVersion) {
    throw new PreferenceError('invalid')
  }
  for (const [section, fields] of Object.entries(defaults)) {
    if (section === 'schemaVersion') continue
    if (!exactKeys(value[section], Object.keys(fields))) throw new PreferenceError('invalid')
  }
  for (const [section, fields] of Object.entries(editable)) {
    for (const [key, choices] of Object.entries(fields)) {
      if (!choices.includes(value[section][key])) throw new PreferenceError('invalid')
    }
  }
  if (!validShortcut(value.shortcuts)) throw new PreferenceError('invalid')
  const { completed, currentStep } = value.onboarding
  if (typeof completed !== 'boolean' || ![0, 1, 2, 3].includes(currentStep) ||
      (completed && currentStep !== 3) ||
      value.privacy.historyEnabled !== false || value.privacy.audioRetention !== false) {
    throw new PreferenceError('invalid')
  }
  return value
}

function parsePreferences(text) {
  if (text === null) return createDefaults()
  try {
    let saved = JSON.parse(text)
    if ([1, 2, 3, 4].includes(saved?.schemaVersion) && Object.hasOwn(saved, 'developer')) {
      throw new PreferenceError('invalid')
    }
    if ([1, 2, 3].includes(saved?.schemaVersion) && Object.hasOwn(saved, 'formatting')) {
      throw new PreferenceError('invalid')
    }
    // Upgrade only the exact legacy shape. Never accept an opt-in from v1.
    if (saved?.schemaVersion === 1 && !Object.hasOwn(saved, 'shortcuts')) {
      saved = { ...saved, schemaVersion: 3, shortcuts: { ...defaultShortcut } }
    }
    if (saved?.schemaVersion === 2 && exactKeys(saved.shortcuts, ['enabled', 'activation', 'mode'])) {
      saved = { ...saved, schemaVersion: 3, shortcuts: { ...saved.shortcuts, behavior: 'preview' } }
    }
    if (saved?.schemaVersion === 3) {
      saved = { ...saved, schemaVersion: 4, formatting: createDefaults().formatting }
    }
    if (saved?.schemaVersion === 4) {
      saved = { ...saved, schemaVersion: 5, developer: createDefaults().developer }
    }
    return validatePreferences(saved)
  } catch (error) {
    if (error instanceof SyntaxError) throw new PreferenceError('invalid')
    throw error
  }
}

// Only a single allowlisted scalar may cross the bridge per update.
function validateUpdate(change) {
  if (!exactKeys(change, ['section', 'key', 'value'])) throw new PreferenceError('payload')
  const { section, key, value } = change
  if (typeof section !== 'string' || typeof key !== 'string' ||
      !Object.hasOwn(editable, section) || !Object.hasOwn(editable[section], key) ||
      !editable[section][key].includes(value)) throw new PreferenceError('payload')
  return { section, key, value }
}

module.exports = { PreferenceError, parsePreferences, validatePreferences, validateUpdate }
