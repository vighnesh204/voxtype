const { defaultShortcut } = require('../../src/core/shortcuts.js')
const { defaults: formatting, developerDefaults } = require('../../src/core/formatting/config.js')

function createDefaults() {
  return {
    schemaVersion: 5,
    developer: { ...developerDefaults },
    formatting: { ...formatting },
    shortcuts: { ...defaultShortcut },
    onboarding: { completed: false, currentStep: 0 },
    appearance: { theme: 'system', sidebarCollapsed: false },
    language: { input: 'auto', output: 'preserve' },
    writing: { mode: 'natural' },
    privacy: { historyEnabled: false, audioRetention: false },
  }
}

module.exports = { createDefaults }
