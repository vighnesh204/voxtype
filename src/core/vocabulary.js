export const categories = Object.freeze(['General', 'Personal', 'Programming', 'Technology', 'Project', 'Company', 'Abbreviation'])
export const maxEntries = 1000

export function normalize(value) {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

function valid(value, limit) {
  return typeof value === 'string' && value.length <= limit * 2 && [...value].length <= limit &&
    value.isWellFormed() && !/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(value) &&
    /[^\s\p{Cf}]/u.test(value)
}

export function fieldError({ phrase, replacement }) {
  if (!valid(phrase, 150)) return 'Enter a spoken phrase of 1–150 characters without control characters.'
  if (!valid(replacement, 500)) return 'Enter a replacement of 1–500 characters without control characters.'
  return ''
}

export function validateWord(entries, draft) {
  const error = fieldError(draft)
  if (error) return error
  const key = normalize(draft.phrase)
  if (entries.some(entry => entry.id !== draft.id && normalize(entry.phrase) === key)) {
    return 'This spoken phrase already exists. Edit the existing word instead.'
  }
  return ''
}

export function searchWords(entries, query, group = '', status = '') {
  const term = normalize(query)
  return entries.filter(({ phrase, replacement, category, enabled }) =>
    (!group || group === category) && (!status || enabled === (status === 'enabled')) &&
    (!term || [phrase, replacement, category].some(value => normalize(value).includes(term))))
}
