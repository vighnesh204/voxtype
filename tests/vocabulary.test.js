import assert from 'node:assert/strict'
import test from 'node:test'
import { searchWords, validateWord } from '../src/renderer/features/dictionary/vocabulary.js'

const word = { id: 'a', phrase: 'use effect', replacement: 'useEffect', category: 'Technical' }
const entries = [word, { id: 'b', phrase: 'sync pad', replacement: 'SyncPad', category: 'Products' }]

test('accepts new mappings and edits to an existing spelling', () => {
  assert.equal(validateWord(entries, { phrase: 'mongo db', replacement: 'MongoDB' }), '')
  assert.equal(validateWord(entries, { ...word, category: 'General' }), '')
})

test('rejects blank fields and normalized collisions on add or edit', () => {
  for (const draft of [
    { ...word, phrase: '   ' },
    { ...word, replacement: ' ' },
    { phrase: 'USE   effect ', replacement: 'another' },
    { ...word, phrase: 'Ｓync pad' },
  ]) assert.ok(validateWord(entries, draft))
})

test('search matches phrases, preferred spellings and categories without changing entries', () => {
  for (const query of [' USE   ef', 'useeffect', 'technical']) {
    assert.deepEqual(searchWords(entries, query), [word])
  }
  assert.deepEqual(searchWords(entries, 'absent'), [])
  assert.deepEqual(searchWords(entries, ''), entries)
})
