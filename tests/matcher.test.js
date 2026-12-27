import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMatcher } from '../src/core/matcher.js'
import { searchWords } from '../src/core/vocabulary.js'

const entry = (phrase, replacement, enabled = true) => ({ phrase, replacement, enabled, id: phrase, category: 'General' })
const match = (...pairs) => createMatcher(pairs.map(pair => entry(...pair)))

test('search combines normalized text, category and status', () => {
  const list = [entry('a', 'café', false), { ...entry('café', 'b'), category: 'Company' }]
  assert.deepEqual(searchWords(list, 'CAFE\u0301', 'General', 'disabled'), [list[0]])
  assert.deepEqual(searchWords(list, '', 'Company', 'enabled'), [list[1]])
})

test('longest enabled phrase wins with shorter fallback', () => {
  const transform = match(['react js developer', 'React.js Developer'], ['react', 'React'],
    ['react js', 'React.js'], ['react js engineer', 'skip', false])
  assert.equal(transform('I am a react js developer. REACT  js engineer, react!').text,
    'I am a React.js Developer. React.js engineer, React!')
})

test('Hinglish, Hindi marks, whitespace and punctuation survive multiple replacements', () => {
  const transform = match(['react js', 'React.js'], ['mongo db', 'MongoDB'], ['नमस्ते दुनिया', 'Hello'])
  assert.equal(transform('नमस्ते दुनिया!\nMaine react js aur mongo db use kiya hai.').text,
    'Hello!\nMaine React.js aur MongoDB use kiya hai.')
})

test('no substrings inside Unicode words or identifiers', () => {
  assert.equal(match(['cat', 'CAT'])('category cat_2 écat catकी (cat)').text, 'category cat_2 écat catकी (CAT)')
})

test('literal technical tokens and markup are plain strings', () => {
  for (const phrase of ['React.js', 'Node.js', 'C++', 'C#', 'useEffect', '/api/user', 'JWT', 'MongoDB', '.*']) {
    assert.equal(match([phrase, '<b>$&</b>'])('(' + phrase + ')').text, '(<b>$&</b>)')
  }
})

test('generated replacements never get rescanned', () => {
  assert.equal(match(['abc', 'xyz'], ['xyz', 'final'])('abc xyz').text, 'xyz final')
})

test('empty, disabled and identical replacements have no highlights', () => {
  for (const transform of [match(), match(['a', 'b', false]), match(['a', 'a'])]) {
    assert.deepEqual(transform('a'), { text: 'a', changes: [] })
  }
})

test('playground highlights map expanded and composed graphemes to original and output slices', () => {
  const input = '😀 e\u0301, ﬃ Ａ!'
  const result = match(['é', 'Coffee'], ['ffi', 'F'], ['a', '字'])(input)
  assert.equal(result.text, '😀 Coffee, F 字!')
  assert.deepEqual(result.changes.map(({ start, end, outputStart, outputEnd }) =>
    [input.slice(start, end), result.text.slice(outputStart, outputEnd)]),
  [['e\u0301', 'Coffee'], ['ﬃ', 'F'], ['Ａ', '字']])
})
