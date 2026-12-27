export const ruleLabels = Object.freeze({
  dictionary: 'Dictionary corrections',
  whitespace: 'Whitespace cleanup',
  fillers: 'Filler-word removal',
  repetition: 'Repeated-word correction',
  capitalization: 'Sentence and pronoun capitalization',
  punctuation: 'Automatic punctuation',
})

export const defaults = Object.freeze(Object.fromEntries(Object.keys(ruleLabels).map(key => [key, true])))

export const developerLabels = Object.freeze({
  terminology: 'Built-in technical vocabulary',
  naming: 'Naming conventions',
  properties: 'Property access',
  routes: 'API routes',
  status: 'HTTP status codes',
})
export const developerDefaults = Object.freeze(Object.fromEntries(Object.keys(developerLabels).map(key => [key, true])))

export function resolveDeveloper(options = {}) {
  if (!options || Object.getPrototypeOf(options) !== Object.prototype ||
      Object.keys(options).some(key => !Object.hasOwn(developerDefaults, key) || typeof options[key] !== 'boolean')) return null
  return { ...developerDefaults, ...options }
}

export function resolveRules(mode, rules = {}) {
  if (!['natural', 'clean', 'developer'].includes(mode) || !rules ||
      Object.getPrototypeOf(rules) !== Object.prototype ||
      Object.keys(rules).some(key => !Object.hasOwn(defaults, key) || typeof rules[key] !== 'boolean')) return null
  const active = { ...defaults, ...rules }
  for (const key of Object.keys(active)) {
    if (mode !== 'clean' && key !== 'dictionary' && !(mode === 'natural' && key === 'whitespace')) active[key] = false
  }
  return active
}
