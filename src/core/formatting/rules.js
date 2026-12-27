const fillers = /^(?:um|uh|umm|uhh|erm)$/i
const repeated = /^(?:the|and|is|on|to|i|we)$/i
const sentenceEnd = /[.!?।]$/u

function edit(part, value, type) {
  if (value !== part.value) {
    part.value = value
    part.type = type
  }
}

export function whitespace(parts) {
  for (const [i, p] of parts.entries()) {
    if (p.kind === 'space') edit(p, i && i < parts.length - 1 ? ' ' : '', 'whitespace')
  }
}

export function removeFillers(parts) {
  let previous
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (!p.value) continue
    const comma = parts[i + 1]?.value === ','
    const after = parts[i + (comma ? 2 : 1)]
    if (p.kind === 'word' && fillers.test(p.value) && !/^[A-Z]+$/.test(p.value) &&
        (!previous || previous.kind === 'space') && after?.kind === 'space' &&
        parts[i + (comma ? 3 : 2)]?.value && !/^(word|say|type|spell|called)$/i.test(parts[i - 2]?.value)) {
      edit(p, '', 'fillers')
      if (comma) edit(parts[i + 1], '', undefined)
      edit(after, '', undefined)
    } else previous = p
  }
}

export function removeRepetition(parts) {
  let last
  let gap
  for (const p of parts) {
    if (!p.value) continue
    if (p.kind === 'space') { gap = p; continue }
    const key = p.kind === 'word' && repeated.test(p.value) && !/^[A-Z]{2,}$/.test(p.value) ? p.value.toLowerCase() : null
    if (key && key === last && gap) {
      p.gapLength = gap.text.length
      edit(gap, '', undefined)
      edit(p, '', 'repetition')
    }
    last = key
    gap = null
  }
}

export function capitalize(parts) {
  let start = true
  for (const p of parts) {
    if (!p.value || p.kind === 'space') continue
    if (p.kind === 'word' && ((start && /^[a-z]/.test(p.value)) || /^i(?:['’](?:m|ll|d|ve))?$/i.test(p.value))) {
      edit(p, p.value[0].toUpperCase() + p.value.slice(1), 'capitalization')
    }
    start = p.kind === 'punct' && sentenceEnd.test(p.value)
  }
}

export function punctuation(parts) {
  const live = parts.filter(p => p.value)
  const additions = []
  let prose = false
  let last
  for (const [i, p] of live.entries()) {
    if (p.kind === 'space') continue
    last = p
    if (p.kind === 'word' || p.kind === 'replacement') prose = true
    if (p.kind !== 'punct') continue
    if (live[i - 1]?.kind === 'space' && i > 1) edit(live[i - 1], '', 'punctuation')
    const next = live[i + 1]
    if (next && (next.kind === 'word' || next.kind === 'replacement' || /^[\p{L}]/u.test(next.value))) {
      additions.push({ start: next.start, text: '', value: ' ', type: 'punctuation' })
    }
  }
  if (prose && last && /[\p{L}\p{M}\p{N}%]$/u.test(last.value) && !/[@\\/]|^www\./i.test(last.value)) {
    additions.push({ start: last.start + last.text.length, text: '', value: '.', type: 'punctuation' })
  }
  return additions
}
