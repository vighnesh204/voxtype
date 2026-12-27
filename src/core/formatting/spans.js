import { normalize } from '../vocabulary.js'

// Return whole lines for structural content. Never run a dictionary across a line break.
const structural = /^(?:\t| {4}| *(?:#{1,6} |[-*+>] |\d+[.)] |\||(?:npm|npx|git|node|yarn|pnpm|curl|pip|python|cd|echo|sudo|docker|powershell|cmd|ls|mkdir|rm|cargo|go run|deno|bun)(?:\s|$)|[$>]\s))|=>|[{}]|[!=<>]=|\w\s*=\s*\S|[\w$]+\([^)]*\)|\[[^\]]*\]\(|\*\*|__|<\/?\w+[^>]*>/iu
const technical = /^(?:npm|npx|git|nodejs|ts|css|html|sql|json|http|https|api|url|ip|cli|ui|ux|jwt|sdk|cpu|gpu|ram|ai|usb|pdf|xml|ssh|localhost)$/i
const negative = /^(?:not|never|no|\p{L}+n['’]t|cannot|nahi|nahin|mat|नहीं|मत)$/iu
const plainWord = /^[\p{L}\p{M}\p{N}_\u200c\u200d]+(?:['’][\p{L}\p{M}]+)*$/u

// Alternatives consume complete values before the ordinary word/space fallback.
// Quotes are opaque, including quoted filler words. No user-defined regexes.
const chunks = /`[^`]*`|“[^”]*”|"[^"]*"|‘[^’]*’|'[^']*'|(?:https?:\/\/|www\.|[a-z]:[\\/]|[.~]*\/|\\\\)\S+|[\w.+%-]+@[\w.-]+\.\w+|HTTP +\d{3}\b|(?:[$₹€£¥] *)?v?\p{N}+(?:[.,:/-]\p{N}+)*(?: *%| *(?:am|pm)\b)?|(?:[a-z]\.){2,}|(?:mr|mrs|dr|ms|prof|etc|vs)\.|c(?:\+\+|#)|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?|[\w-]+(?:[\\/][\w.-]+)+|[\p{L}\p{M}\p{N}_\u200c\u200d]+(?:['’][\p{L}\p{M}]+)*| +|\.{2,}|[!?]+|./giu

export function splitLines(input, developer = false) {
  let fence
  return input.split(/(\r\n|[\r\n\u2028\u2029])/u).map((text, i) => {
    if (i % 2) return { text, opaque: true }
    const marker = text.match(/^ *(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && text.trim() === marker) fence = null
      return { text, opaque: true }
    }
    fence = marker
    const expression = /(?:\s[-+*/%<>]\s|--\w|\w\[|\w::|&&|\|\||;\s*$|\b(?!C\+)\w+\+\+(?!\w)|\b\w+--(?!\w))/.test(text)
    const indentation = i > 0 && /^ +\S/.test(text)
    // Only exempt spoken package names from the command-prefix test.
    const probe = developer ? text.replace(/^( *)(?:git(?= +hub\b)|node(?= +js\b))/i, '$1spoken') : text
    const code = developer && /^(?: *(?:import|export|const|let|var|return|throw|function|class)\b| *\/\/)/.test(text)
    return { text, opaque: Boolean(marker || indentation || structural.test(probe) || code || expression || (text.match(/`/g)?.length ?? 0) % 2) }
  })
}

function part(text, start, kind, value = text, type) {
  return { text, start, kind, value, type }
}

export function tokenize(line, offset, developer = false) {
  const parts = []
  for (const { 0: text, index } of line.matchAll(chunks)) {
    let kind = 'protected'
    if (/^ +$/.test(text)) kind = 'space'
    else if (plainWord.test(text)) {
      const key = normalize(text)
      const spoken = developer && /^(?:json|api|css|jwt|http|git)$/.test(key)
      const attached = developer && (/[-$@#]/.test(line[index - 1] ?? '') || line[index + text.length] === '-')
      if (!attached && !negative.test(key) && (spoken || !technical.test(key)) &&
          !/[\p{N}_]|[a-z][A-Z]/u.test(text)) kind = 'word'
    } else if (/^(?:[,.।:;]|[!?]+)$/.test(text)) kind = 'punct'
    parts.push(part(text, offset + index, kind))
  }
  return parts
}

// Only ordinary spans enter the existing Trie. Map matches back to source offsets
// before any edits. Its whitespace tokens already fold repeated spaces.
export function substitute(parts, matcher, targets, type = 'dictionary') {
  const result = []
  let i = 0
  while (i < parts.length) {
    if (parts[i].kind === 'protected' || parts[i].kind === 'replacement') {
      result.push(parts[i++])
      continue
    }
    const first = i
    while (i < parts.length && parts[i].kind !== 'protected' && parts[i].kind !== 'replacement') i++
    const run = parts.slice(first, i)
    const source = run.map(p => p.text).join('')
    const base = run[0].start
    const { changes, text } = matcher(source, { includeIdentical: true })
    let cursor = 0
    for (const { start, end, outputStart, outputEnd } of changes) {
      while (cursor < run.length && run[cursor].start < base + start) result.push(run[cursor++])
      const original = source.slice(start, end)
      const value = targets.has(original) ? original : text.slice(outputStart, outputEnd)
      result.push(part(original, base + start, 'replacement', value, value === original ? undefined : type))
      while (cursor < run.length && run[cursor].start < base + end) cursor++
    }
    result.push(...run.slice(cursor))
  }
  return result
}
