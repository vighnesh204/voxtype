export const ruleLabels = Object.freeze({
  dictionary: 'Dictionary corrections',
  whitespace: 'Whitespace cleanup',
  fillers: 'Filler-word removal',
  repetition: 'Repeated-word correction',
  capitalization: 'Sentence and pronoun capitalization',
  punctuation: 'Automatic punctuation',
})

export const defaults = Object.freeze(Object.fromEntries(Object.keys(ruleLabels).map(key => [key, true])))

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
