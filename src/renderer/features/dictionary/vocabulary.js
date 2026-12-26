function normalize(value) {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function validateWord(entries, draft) {
  const phrase = normalize(draft.phrase)
  if (!phrase || !draft.replacement.trim()) return 'Enter both a spoken phrase and a replacement.'
  if (entries.some(entry => entry.id !== draft.id && normalize(entry.phrase) === phrase)) {
    return 'This spoken phrase already exists. Edit the existing word instead.'
  }
  return ''
}

export function searchWords(entries, query) {
  const term = normalize(query)
  return entries.filter(({ phrase, replacement, category }) =>
    [phrase, replacement, category].some(value => normalize(value).includes(term))
  )
}
