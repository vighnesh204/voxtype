import { createMatcher } from '../matcher.js'
import { fieldError, maxEntries } from '../vocabulary.js'
import { resolveDeveloper, resolveRules } from './config.js'
import { parseDeveloper } from './developer/parser.js'
import { applyVocabulary } from './developer/vocabulary.js'
import { splitLines, substitute, tokenize } from './spans.js'
import { whitespace, removeFillers, removeRepetition, capitalize, punctuation } from './rules.js'

export const maxInput = 4000
const maxOutput = 32000

function result(originalText, mode, formattedText, changes = [], warnings = []) {
  const counts = {}
  for (const { type } of changes) counts[type] = (counts[type] ?? 0) + 1
  return { originalText, formattedText, mode, changes, warnings, statistics: { total: changes.length, counts } }
}

// Emit in source order. Each span owns its original range even when deleted.
// Insertions consume no original text. Offsets are half-open UTF-16 ranges.
function assemble(input, parts, mode, warnings) {
  const changes = []
  let text = ''
  let cursor = 0
  for (const p of parts) {
    if (p.start !== cursor || !input.startsWith(p.text, cursor) ||
        (p.kind === 'protected' && p.value !== p.text) ||
        (p.kind === 'replacement' && p.value !== p.approved)) {
      return result(input, mode, input, [], ['A protected value could not be verified. Original retained.'])
    }
    const outputStart = text.length
    cursor += p.text.length
    text += p.value
    if (text.length > maxOutput) return result(input, mode, input, [], ['Output limit reached. Original retained.'])
    if (p.type && p.value !== p.text) {
      // A deleted repeat owns its preceding gap. A filler owns its trailing comma and space.
      const start = p.type === 'repetition' ? p.start - (p.gapLength ?? 0) : p.start
      changes.push({ type: p.type, start, end: cursor, outputStart, outputEnd: text.length })
    } else if (!p.value && p.text && changes.at(-1)?.type === 'fillers' && changes.at(-1).end === p.start) {
      changes.at(-1).end = cursor
    }
  }
  if (cursor !== input.length || (/[\p{L}\p{N}]/u.test(input) && !/[\p{L}\p{N}]/u.test(text))) {
    return result(input, mode, input, [], ['Content could not be verified. Original retained.'])
  }
  return result(input, mode, text, changes, warnings)
}

/** Compile a bounded dictionary snapshot once. Pass null for unavailable storage. */
export function createFormatter(entries = []) {
  let matcher
  const targets = new Set()
  try {
    if (Array.isArray(entries) && entries.length <= maxEntries &&
        entries.every(item => item && typeof item.enabled === 'boolean' && !fieldError(item))) {
      const snapshot = entries.filter(item => item.enabled).map(({ phrase, replacement }) =>
        ({ phrase, replacement, enabled: true }))
      for (const item of snapshot) targets.add(item.replacement)
      matcher = createMatcher(snapshot)
    }
  } catch {
    matcher = undefined
  }

  return function format(input, options = {}) {
    const original = typeof input === 'string' ? input : ''
    let mode = 'natural'
    const fallback = message => result(original, mode, original, [], [message])
    try {
      if (typeof input !== 'string' || input.length > maxInput || !input.isWellFormed() ||
          /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input)) return fallback('Enter valid text up to 4,000 characters.')
      if (!options || Object.getPrototypeOf(options) !== Object.prototype ||
          Object.keys(options).some(key => !['mode', 'rules', 'developer'].includes(key))) return fallback('Invalid formatting options.')
      mode = options.mode === undefined ? 'natural' : options.mode
      if (mode === 'professional') return fallback('Professional rewriting requires a verified local model.')
      const rules = resolveRules(mode, options.rules)
      const developer = mode === 'developer' && resolveDeveloper(options.developer)
      if (developer === null) return fallback('Invalid Developer preferences. Original retained.')
      if (!rules) return fallback('Invalid formatting preferences. Original retained.')
      if (!input.trim()) return result(input, mode, input)
      const warnings = rules.dictionary && !matcher ? ['Dictionary unavailable. Skipped dictionary corrections.'] : []
      const output = []
      let offset = 0
      for (const { text, opaque } of splitLines(input, Boolean(developer))) {
        if (opaque) {
          output.push({ start: offset, text, value: text, kind: 'protected' })
        } else {
          let parts = tokenize(text, offset, Boolean(developer))
          if (developer) parts = parseDeveloper(parts, developer)
          if (rules.dictionary && matcher && targets.size) parts = substitute(parts, matcher, targets)
          if (developer) parts = applyVocabulary(parts, developer)
          for (const p of parts) if (p.kind === 'replacement') p.approved = p.value
          if (rules.whitespace) whitespace(parts)
          if (rules.fillers) removeFillers(parts)
          if (rules.repetition) removeRepetition(parts)
          if (rules.capitalization) capitalize(parts)
          const insertions = rules.punctuation ? punctuation(parts) : []
          let i = 0
          for (const p of parts) {
            while (insertions[i]?.start === p.start) output.push(insertions[i++])
            output.push(p)
          }
          output.push(...insertions.slice(i))
        }
        offset += text.length
      }
      return assemble(input, output, mode, warnings)
    } catch {
      return fallback('Formatting failed. Original retained.')
    }
  }
}

/** One-shot formatter. Options contain mode and partial boolean rules. */
export function formatText(input, options, entries) {
  return createFormatter(entries)(input, options)
}
