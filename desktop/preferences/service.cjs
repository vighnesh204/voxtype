const { createDefaults } = require('./defaults.cjs')
const { isDeepStrictEqual } = require('node:util')
const { PreferenceError, parsePreferences, validatePreferences, validateUpdate } = require('./schema.cjs')

function createPreferencesService(storage, shortcuts) {
  let current
  let source
  let queue = Promise.resolve()

  // Serialize the entire read/modify/write transaction, including reloads.
  function enqueue(task) {
    const result = queue.then(task)
    queue = result.catch(() => {})
    return result
  }

  function get() {
    return enqueue(async () => {
      current = undefined
      try {
        source = await storage.read()
        current = parsePreferences(source)
      } finally {
        shortcuts?.restore(current?.shortcuts ?? createDefaults().shortcuts)
      }
      return structuredClone(current)
    })
  }

  async function commit(apply) {
    if (!current) throw new PreferenceError('unavailable')
    const next = structuredClone(current)
    apply(next)
    validatePreferences(next)
    if (!isDeepStrictEqual(next, current)) {
      source = await storage.save(next, source)
      current = next
    }
    return structuredClone(current)
  }

  function change(apply) {
    return enqueue(() => commit(apply))
  }

  function configureShortcut(operation, activation) {
    return enqueue(async () => {
      if (!current || !shortcuts) throw new PreferenceError('unavailable')
      const config = { ...current.shortcuts }
      if (operation === 'update') config.activation = activation
      else if (operation === 'behavior') config.behavior = activation
      else if (operation === 'enable' || operation === 'disable') {
        config.enabled = operation === 'enable'
        if (!config.enabled) config.behavior = 'preview'
      }
      else throw new PreferenceError('payload')
      await shortcuts.change(config, () => commit(next => { next.shortcuts = config }), operation === 'behavior')
      return shortcuts.status()
    })
  }

  return {
    get,
    snapshot: () => current && structuredClone(current),
    configureShortcut,
    enterTemporary: () => enqueue(() => {
      current = undefined
      shortcuts?.restore(createDefaults().shortcuts)
    }),
    update: patch => change(next => {
      const { section, key, value } = validateUpdate(patch)
      next[section][key] = value
    }),
    step: target => change(({ onboarding }) => {
      if (onboarding.completed || ![0, 1, 2, 3].includes(target) ||
          Math.abs(onboarding.currentStep - target) !== 1) throw new PreferenceError('payload')
      onboarding.currentStep = target
    }),
    complete: () => change(({ onboarding }) => {
      if (onboarding.currentStep !== 3 || onboarding.completed) throw new PreferenceError('payload')
      onboarding.completed = true
    }),
    restart: () => change(next => {
      next.onboarding = createDefaults().onboarding
    }),
    reset: () => enqueue(async () => {
      const saved = await commit(next => Object.assign(next, createDefaults()))
      shortcuts?.restore(saved.shortcuts)
      return saved
    }),
    drained: () => queue,
  }
}

module.exports = { createPreferencesService }
