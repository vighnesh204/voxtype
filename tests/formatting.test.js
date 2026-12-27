import test from 'node:test'
import assert from 'node:assert/strict'
import { createFormatter, formatText, maxInput } from '../src/core/formatting/index.js'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { parsePreferences, validateUpdate } from '../desktop/preferences/schema.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { features, availability } from '../src/core/features.js'

const clean = { mode: 'clean' }
const entry = (phrase, replacement, enabled = true) => ({ phrase, replacement, enabled })
const entries = [
  entry('vox type', 'VoxType'), entry('react', 'React'), entry('react js', 'React.js'),
  entry('sync pad', 'SyncPad'), entry('mongo db', 'MongoDB'), entry('use effect', 'useEffect'),
  entry('test', 'wrong', false),
]
const format = createFormatter(entries)
for (const [name, input, expected] of [
  ['spaces', '  hello    everyone   how are you  ', 'Hello everyone how are you.'],
  ['paragraphs', 'hello\r\n\r\nworld', 'Hello.\r\n\r\nWorld.'],
  ['fillers', 'um I am working on VoxType', 'I am working on VoxType.'],
  ['filler punctuation', 'uh, erm, i am here', 'I am here.'],
  ['word boundaries', 'summer hummus drum', 'Summer hummus drum.'],
  ['meaningful words', 'I actually basically like right well just so', 'I actually basically like right well just so.'],
  ['quoted filler', 'say "um" and “uh” again', 'Say "um" and “uh” again.'],
  ['accidental repeats', 'we we completed the the implementation', 'We completed the implementation.'],
  ['internal repeats', 'I am working on on a project', 'I am working on a project.'],
  ['deliberate repeats', 'very very important no no never never had had that that bye bye 2 2',
    'Very very important no no never never had had that that bye bye 2 2.'],
  ['sentence starts', 'i am learning today. i enjoy building projects.', 'I am learning today. I enjoy building projects.'],
  ['contractions', "today i think i'm ready and i’ll go", "Today I think I'm ready and I’ll go."],
  ['punctuation', 'hello , how are you ?', 'Hello, how are you?'],
  ['adjacent punctuation', 'hello,world!yes', 'Hello, world! Yes.'],
  ['ellipsis', 'wait...', 'Wait...'],
  ['Hindi', 'हाँ हाँ नहीं मत करो ।', 'हाँ हाँ नहीं मत करो।'],
  ['Hinglish', 'maine sync pad mein mongo db use kiya hai', 'Maine SyncPad mein MongoDB use kiya hai.'],
  ['mixed identifiers', 'maine useEffect fix kiya hai deploy mat karna', 'Maine useEffect fix kiya hai deploy mat karna.'],
  ['timed warning', 'please do not deploy at 5 PM', 'Please do not deploy at 5 PM.'],
  ['dictionary pipeline', 'um i am working on vox type and and react js', 'I am working on VoxType and React.js.'],
  ['disabled mapping', 'test this', 'Test this.'],
  ['combining characters', 'cafe\u0301 is good', 'Cafe\u0301 is good.'],
  ['emoji', 'hello 😀', 'Hello 😀'],
]) {
  test('Clean mode handles ' + name, () => {
    const value = format(input, clean)
    assert.equal(value.originalText, input)
    assert.equal(value.formattedText, expected)
    assert.deepEqual(value.warnings, [])
    assert.equal(format(value.formattedText, clean).formattedText, expected)
  })
}

for (const input of [
  'https://example.com/api/user', 'developer@example.com', '/api/user/profile', 'C:\\Dev\\my-file.js',
  '₹15,000 99.5% 3.14 2026-12-27 10:30 AM v1.2.3 HTTP 404 127.0.0.1',
  'useEffect useState useMemo getUserById npm iPhone eBay JavaScript Node.js React.js C++ C#',
  'git commit -m "um  hello"', 'npm run build', 'const i = "um  example";',
  '`um   i i use effect`', '```js\num    foo\n\nuse effect\n```',
  '- um  the the\n1. i i\n    um hello', 'x + y', '    indented   code',
]) {
  test('protected sample ' + input.slice(0, 22), () => {
    const result = format(input, clean)
    assert.equal(result.formattedText, input)
    assert.deepEqual(result.warnings, [])
  })
}

test('negation and sensitive values bypass even conflicting dictionary rules', () => {
  const values = ["not", "never", "no", "don't", "cannot", "nahi", "nahin", "mat", "नहीं", "मत",
    '₹15,000', '99.5%', '10:30 AM', 'HTTP 404', 'useEffect', '/api/user', 'a@b.com']
  const input = 'keep ' + values.join(' ') + ' safe'
  assert.equal(formatText(input, clean, values.map(v => entry(v, 'lost'))).formattedText,
    'Keep ' + values.join(' ') + ' safe.')
})

test('dictionary output is atomic and exact target chains stabilize', () => {
  const apply = createFormatter([entry('abc', 'xyz'), entry('xyz', 'final'), entry('widget', 'i  um and and')])
  assert.equal(apply('abc', clean).formattedText, 'xyz.')
  assert.equal(apply('xyz.', clean).formattedText, 'xyz.')
  assert.equal(apply('widget', clean).formattedText, 'i  um and and.')
})

test('mode restrictions and individual switches', () => {
  const text = '  um i i use effect  '
  assert.equal(format(text).formattedText, 'um i i useEffect')
  assert.equal(format(text, { mode: 'developer' }).formattedText, '  um i i useEffect  ')
  assert.equal(format(text, { mode: 'clean', rules: { fillers: false, repetition: false,
    dictionary: false, capitalization: false, punctuation: false } }).formattedText, 'um i i use effect')
  assert.equal(format(text, { rules: { whitespace: false } }).formattedText, '  um i i useEffect  ')
  const pro = format(text, { mode: 'professional' })
  assert.equal(pro.formattedText, text)
  assert.match(pro.warnings[0], /model/)
  assert.equal(availability(features.rewriting), 'Planned')
  assert.equal(availability(features.formatting), 'Available')
})

test('highlight source and output ranges survive removals, Unicode and insertions', () => {
  const result = format('um i i 😀 use effect ,ok', clean)
  assert.equal(result.formattedText, 'I 😀 useEffect, ok.')
  const edits = result.changes.map(c => [
    result.originalText.slice(c.start, c.end), result.formattedText.slice(c.outputStart, c.outputEnd),
  ])
  assert.deepEqual(edits, [['um ', ''], ['i', 'I'], [' i', ''], ['use effect', 'useEffect'], [' ', ''], ['', ' '], ['', '.']])
  assert.equal(result.statistics.total, edits.length)
})

test('invalid input or configuration retains original safely', () => {
  for (const value of [null, 3, {}, '\ud800', 'a'.repeat(maxInput + 1)]) {
    const result = format(value, clean)
    assert.ok(result.warnings.length)
    assert.equal(result.formattedText, typeof value === 'string' ? value : '')
  }
  for (const value of ['', '   ', '\n']) assert.equal(format(value, clean).formattedText, value)
  for (const options of [null, { mode: 'missing' }, { rules: { fillers: 1 } }, { rules: { invalid: true } }]) {
    assert.ok(format('sample', options).warnings.length)
  }
})

test('unavailable dictionary still allows safe rules and warns', () => {
  const result = formatText('hello', clean, null)
  assert.equal(result.formattedText, 'Hello.')
  assert.ok(result.warnings.length)
})

test('excessive expansion and lost meaningful text fall back', () => {
  for (const [text, replacement] of [['word '.repeat(100), 'x'.repeat(500)], ['word', '...']]) {
    const result = formatText(text, clean, [entry('word', replacement)])
    assert.equal(result.formattedText, text)
    assert.ok(result.warnings.length)
  }
})

test('formatter snapshots vocabulary without mutation', () => {
  const item = entry('hello', 'Hi')
  const apply = createFormatter([item])
  assert.deepEqual(item, entry('hello', 'Hi'))
  item.replacement = 'Changed'
  assert.equal(apply('hello').formattedText, 'Hi')
})

test('capitalized phrase matching preserves dictionary case across repeated spaces', () => {
  assert.equal(format('REACT   JS and USE EFFECT', clean).formattedText, 'React.js and useEffect.')
})

test('deletions and insertions can reconstruct both original and formatted views', () => {
  const result = format('um, we we work on vox type ,today', clean)
  let reconstructed = result.formattedText
  for (const c of result.changes.toReversed()) {
    reconstructed = reconstructed.slice(0, c.outputStart) +
      result.originalText.slice(c.start, c.end) + reconstructed.slice(c.outputEnd)
  }
  assert.equal(reconstructed, result.originalText)
  assert.equal(result.formattedText, 'We work on VoxType, today.')
})

test('email and route endings, short indentation and paragraph boundaries are preserved', () => {
  const input = 'contact dev@example.com\n  keep   this\nvisit /api/users\nwe\nwe'
  assert.equal(format(input, clean).formattedText, 'Contact dev@example.com\n  keep   this\nVisit /api/users\nWe.\nWe.')
})

test('normalized negations cannot be replaced by a vocabulary mapping', () => {
  assert.equal(formatText('do ｎｏｔ go', clean, [entry('not', 'now')]).formattedText, 'Do ｎｏｔ go.')
})

test('v3 migration keeps existing preferences and defers persistence until update', async () => {
  const old = createDefaults()
  delete old.formatting
  delete old.developer
  old.schemaVersion = 3
  old.writing.mode = 'clean'
  old.appearance.sidebarCollapsed = true
  old.language.input = 'hinglish'
  old.shortcuts.enabled = true
  old.shortcuts.behavior = 'record'
  let saved = JSON.stringify(old)
  const service = createPreferencesService({
    read: async () => saved, save: async next => (saved = JSON.stringify(next)),
  })
  const migrated = await service.get()
  assert.deepEqual(JSON.parse(saved), old)
  assert.deepEqual(migrated, { ...createDefaults(), ...old, schemaVersion: 5 })
  await service.update({ section: 'formatting', key: 'fillers', value: false })
  assert.equal((await service.get()).formatting.fillers, false)
  assert.deepEqual(JSON.parse(saved).shortcuts, old.shortcuts)
})

test('corrupt formatting preferences and unknown patches are rejected', () => {
  const saved = createDefaults()
  saved.formatting.fillers = 1
  assert.throws(() => parsePreferences(JSON.stringify(saved)), { code: 'invalid' })
  assert.throws(() => validateUpdate({ section: 'formatting', key: 'disableProtection', value: true }), { code: 'payload' })
})
