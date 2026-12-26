const { defaultShortcut } = require('../../src/core/shortcuts.js')

function createDefaults() {
  return {
    schemaVersion: 2,
    shortcuts: { ...defaultShortcut },
    onboarding: { completed: false, currentStep: 0 },
    appearance: { theme: 'system', sidebarCollapsed: false },
    language: { input: 'auto', output: 'preserve' },
    writing: { mode: 'natural' },
    privacy: { historyEnabled: false, audioRetention: false },
  }
}

module.exports = { createDefaults }
