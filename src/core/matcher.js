// Align normalized tokens to original grapheme boundaries. Never slice a
// compatibility expansion or a combining sequence in the middle.
const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })
const word = /[\p{L}\p{N}\p{M}\p{Pc}\u200c\u200d]/u

function tokens(text) {
  const parts = []
  for (const { segment, index } of segmenter.segment(text)) {
    const end = index + segment.length
    for (const char of segment.normalize('NFKC')) {
      const kind = word.test(char) ? 'word' : /\s/u.test(char) ? 'space' : 'symbol'
      const last = parts.at(-1)
      if (kind !== 'symbol' && kind === last?.kind) {
        if (kind === 'word') last.key += char
        last.end = end
      } else {
        parts.push({ key: kind === 'space' ? ' ' : char, kind, start: index, end })
      }
    }
  }
  for (const part of parts) part.key = part.key.toLowerCase()
  return parts
}

export function createMatcher(entries) {
  const root = new Map()
  for (const entry of entries) {
    if (!entry.enabled) continue
    let branch = root
    for (const { key } of tokens(entry.phrase.trim())) {
      if (!branch.has(key)) branch.set(key, new Map())
      branch = branch.get(key)
    }
    branch.set(null, entry)
  }

  return function transform(input, { includeIdentical = false } = {}) {
    const parts = root.size ? tokens(input) : []
    const changes = []
    let cursor = 0
    let text = ''
    for (let i = 0; i < parts.length;) {
      const start = parts[i].start
      if (i && parts[i - 1].end > start) { i++; continue }
      let branch = root
      let best
      for (let j = i; j < parts.length; j++) {
        const node = branch.get(parts[j].key)
        if (!node) break
        branch = node
        const entry = branch.get(null)
        const end = parts[j].end
        if (entry && !(parts[j + 1]?.start < end)) best = { entry, end, next: j + 1 }
      }
      if (!best) { i++; continue }
      const { entry, end, next } = best
      text += input.slice(cursor, start)
      const outputStart = text.length
      text += entry.replacement
      if (includeIdentical || input.slice(start, end) !== entry.replacement) {
        changes.push({ id: entry.id, start, end, outputStart, outputEnd: text.length })
      }
      cursor = end
      i = next
    }
    return { text: text + input.slice(cursor), changes }
  }
}
