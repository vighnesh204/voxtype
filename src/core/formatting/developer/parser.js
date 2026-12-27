import { normalize } from '../../vocabulary.js'

const styles = new Set(['camel', 'pascal', 'snake', 'kebab', 'constant'])
const digits = new Map('zero one two three four five six seven eight nine'.split(' ').map((word, i) => [word, String(i)]))
const conversation = /^(?:and|or|then|please|return|is|are|was|will|should|can|could|would|the|this|that|for|with|to|in|i|we|you|now|today|tomorrow|because|but|looks|works|means|sounds|aur|hai|hain|mein|kiya|karo|karna|end|case|slash)$/i
const reserved = new Set('await break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield'.split(' '))

function identifier(style, words) {
  const title = word => word[0].toUpperCase() + word.slice(1)
  if (style === 'constant') return words.join('_').toUpperCase()
  if (style === 'snake') return words.join('_')
  if (style === 'kebab') return words.join('-')
  return words.map((word, i) => i === 0 && style === 'camel' ? word : title(word)).join('')
}

function boundary(parts, end) {
  if (parts[end]?.kind === 'space') end++
  return end === parts.length || parts[end]?.kind === 'punct'
}

function readName(parts, start, style) {
  const words = []
  let end = start + 3
  while (parts[end]?.kind === 'space' && parts[end + 1]) {
    const p = parts[end + 1]
    if (/^end$/i.test(p.text) && parts[end + 2]?.kind === 'space' && /^identifier$/i.test(parts[end + 3]?.text)) {
      return words.length ? { end: end + 4, value: identifier(style, words) } : null
    }
    const number = words.length && /^\d{1,6}$/.test(p.text)
    const nameWord = p.kind === 'word' || /^(?:url|ip|ui|sdk|sql|html|cli)$/i.test(p.text)
    if (words.length >= 8 || (!number && (!nameWord || !/^[a-z]{1,32}$/i.test(p.text))) ||
        conversation.test(p.text)) break
    words.push(p.text.toLowerCase())
    end += 2
  }
  const previous = parts[start - 1]?.kind === 'space' ? start - 2 : start - 1
  const standalone = previous < 0 || parts[previous].kind === 'punct'
  if (!words.length || words.length > 5 || !standalone || !boundary(parts, end)) return null
  return { end, value: identifier(style, words) }
}

function readRoute(parts, start) {
  let end = start + 1
  const segments = ['api']
  while (parts[end]?.kind === 'space' && /^slash$/i.test(parts[end + 1]?.text)) {
    const p = parts[end + 3]
    if (segments.length > 8 || parts[end + 2]?.kind !== 'space' || p?.kind !== 'word' ||
        !/^[a-z]{1,32}$/i.test(p.text) || conversation.test(p.text)) return null
    segments.push(p.text.toLowerCase())
    end += 4
  }
  if (segments.length === 1) return null
  if (parts[end]?.kind === 'space' && /^end$/i.test(parts[end + 1]?.text) &&
      parts[end + 2]?.kind === 'space' && /^route$/i.test(parts[end + 3]?.text)) end += 4
  else if (!boundary(parts, end)) return null
  return { end, value: '/' + segments.join('/') }
}

function readStatus(parts, start) {
  let end = start + 3
  if (parts[end]?.kind !== 'space') return null
  let code = parts[end + 1]?.text
  if (/^[1-5]\d\d$/.test(code)) end += 2
  else {
    code = ''
    for (let count = 0; count < 3; count++) {
      const digit = digits.get(parts[end + 1]?.text.toLowerCase())
      if (parts[end]?.kind !== 'space' || digit === undefined) return null
      code += digit
      end += 2
    }
  }
  const next = parts[end]?.kind === 'space' ? parts[end + 1]?.text : undefined
  if (!/^[1-5]\d\d$/.test(code) || digits.has(next?.toLowerCase()) || /^\d/.test(next) ||
      (!boundary(parts, end) && parts[end]?.kind !== 'space')) return null
  return { end, value: 'HTTP ' + code }
}

// Consume a bounded, explicit request once. Failed requests stay verbatim up
// to punctuation so an inner phrase cannot accidentally become a second rule.
export function parseDeveloper(parts, options) {
  const output = []
  for (let i = 0; i < parts.length;) {
    const p = parts[i]
    const first = p.kind === 'word' ? normalize(p.text) : ''
    const second = parts[i + 1]?.kind === 'space' ? parts[i + 2]?.text.toLowerCase() : ''
    let type
    let match
    if (styles.has(first) && second === 'case') {
      type = 'naming'
      match = readName(parts, i, first)
      if (match && reserved.has(match.value)) match = null
    } else if (first === 'api' && second === 'slash') {
      type = 'routes'
      match = readRoute(parts, i)
    } else if (first === 'http' && second === 'status') {
      type = 'status'
      match = readStatus(parts, i)
    } else {
      output.push(p)
      i++
      continue
    }
    let end = match?.end ?? i + 3
    if (!match) while (end < parts.length && parts[end].kind !== 'punct') end++
    const text = parts.slice(i, end).map(item => item.text).join('')
    if (match && options[type]) {
      output.push({ text, start: p.start, value: match.value, kind: 'replacement', type })
    } else {
      output.push({ text, start: p.start, value: text, kind: 'protected' })
    }
    i = end
  }
  return output
}
