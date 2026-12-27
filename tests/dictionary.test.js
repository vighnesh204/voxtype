import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createDictionaryStorage, createJsonStorage } from '../desktop/preferences/storage.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { createDictionary } from '../desktop/dictionary/service.cjs'
import { registerDictionary } from '../desktop/dictionary/ipc.cjs'
import { validateOperation, validateDictionary } from '../desktop/dictionary/schema.cjs'

const draft = { phrase: 'use effect', replacement: 'useEffect', category: 'Programming', enabled: true }

async function fixture(t) {
  const dir = await fs.mkdtemp(path.resolve(import.meta.dirname, '..', '.voxtype-test-'))
  const name = path.basename(dir)
  const file = path.join(dir, 'dictionary.json')
  const storage = createDictionaryStorage(name)
  t.after(async () => {
    if ((await fs.lstat(dir)).isSymbolicLink()) return fs.unlink(dir)
    for (const child of await fs.readdir(dir)) await fs.unlink(path.join(dir, child))
    await fs.rmdir(dir)
  })
  const service = createDictionary(storage)
  assert.deepEqual(await service.run('list'), [])
  return { name, dir, file, storage, run: service.run }
}

test('empty load creates no file and first add survives a fresh service', async t => {
  const { dir, run, storage } = await fixture(t)
  assert.deepEqual(await fs.readdir(dir), [])
  const entries = await run('add', draft)
  assert.deepEqual(await createDictionary(storage).run('list'), entries)
  assert.equal(entries[0].replacement, 'useEffect')
  assert.equal(entries[0].createdAt, entries[0].updatedAt)
})

test('editing preserves identity, toggles persist and removal empties the file', async t => {
  const { run } = await fixture(t)
  const [first] = await run('add', draft)
  const [edited] = await run('update', first.id, { ...draft, replacement: 'UseEffect' })
  assert.equal(edited.createdAt, first.createdAt)
  assert.equal(edited.replacement, 'UseEffect')
  await run('setEnabled', first.id, false)
  assert.equal((await run('list'))[0].enabled, false)
  assert.equal((await run('setEnabled', first.id, true))[0].enabled, true)
  await run('remove', first.id)
  assert.deepEqual(await run('list'), [])
  await assert.rejects(run('remove', first.id), { code: 'missing' })
})

test('queued adds serialize, including normalized duplicates of disabled entries', async t => {
  const { run } = await fixture(t)
  const results = await Promise.allSettled([
    run('add', { ...draft, enabled: false }),
    run('add', { ...draft, phrase: ' ＵＳＥ   Effect ' }),
    run('add', { ...draft, phrase: 'हिन्दी' }),
  ])
  assert.equal(results[1].reason.code, 'duplicate')
  const entries = await run('list')
  assert.deepEqual(entries.map(item => item.phrase), ['use effect', 'हिन्दी'])
  await assert.rejects(run('update', entries[1].id, draft), { code: 'duplicate' })
})

test('operation checks bound Unicode lengths, reject controls, bad types, IDs and extra fields', () => {
  validateOperation('add', [{ ...draft, phrase: '😀'.repeat(150), replacement: '字'.repeat(500) }])
  for (const patch of [{ phrase: '' }, { phrase: '  ' }, { replacement: ' ' }, { phrase: 'a\0' },
    { replacement: '\ud800' }, { phrase: '😀'.repeat(151) }, { replacement: 'x'.repeat(501) },
    { phrase: [] }, { category: 'custom' }, { enabled: 1 }, { path: 'file' }]) {
    assert.throws(() => validateOperation('add', [{ ...draft, ...patch }]), { code: 'payload' })
  }
  assert.throws(() => validateOperation('remove', ['../file']), { code: 'payload' })
  assert.throws(() => validateDictionary({ schemaVersion: 1, entries: Array(1001) }), { code: 'invalid' })
})

for (const [label, data, code] of [
  ['malformed JSON', '{', 'invalid'],
  ['malformed UTF-8', Buffer.from([255]), 'invalid'],
  ['unknown version', '{"schemaVersion":2,"entries":[]}', 'unsupported'],
  ['bad entry', '{"schemaVersion":1,"entries":[{}]}', 'invalid'],
  ['oversized file', Buffer.alloc(4194305), 'invalid'],
]) {
  test(label + ' blocks writes and preserves original bytes', async t => {
    const { run, file } = await fixture(t)
    await fs.writeFile(file, data)
    await assert.rejects(run('list'), { code })
    await assert.rejects(run('add', draft), { code: 'unavailable' })
    assert.deepEqual(await fs.readFile(file), Buffer.from(data))
  })
}

test('duplicate stored phrases block loading even with distinct IDs', async t => {
  const { run, file } = await fixture(t)
  await run('add', draft)
  const entries = await run('add', { ...draft, phrase: 'two' })
  entries[1].phrase = 'USE EFFECT'
  const raw = JSON.stringify({ schemaVersion: 1, entries })
  await fs.writeFile(file, raw)
  await assert.rejects(run('list'), { code: 'invalid' })
  assert.equal(await fs.readFile(file, 'utf8'), raw)
})

test('interrupted save protects pending data and failed deletion can be retried', async t => {
  const { dir, run } = await fixture(t)
  const [item] = await run('add', draft)
  const pending = path.join(dir, 'dictionary.pending')
  await fs.writeFile(pending, 'unfinished')
  await assert.rejects(run('remove', item.id), { code: 'pending' })
  assert.equal(await fs.readFile(pending, 'utf8'), 'unfinished')
  assert.deepEqual(await run('list'), [item])
  await fs.unlink(pending)
  assert.deepEqual(await run('remove', item.id), [])
})

test('stale instance cannot replace a newer snapshot', async t => {
  const { run, storage } = await fixture(t)
  const second = createDictionary(storage)
  await second.run('list')
  const saved = await run('add', draft)
  await assert.rejects(second.run('add', draft), { code: 'changed' })
  assert.deepEqual(await second.run('list'), saved)
})

test('unsafe paths and multiply linked dictionary files are rejected', async t => {
  assert.throws(() => createDictionaryStorage('../data'), { code: 'unsafe' })
  const { file, dir, run } = await fixture(t)
  await run('add', draft)
  await fs.link(file, path.join(dir, 'other'))
  await assert.rejects(run('list'), { code: 'unsafe' })
})

test('onboarding restart and preference reset leave dictionary bytes intact', async t => {
  const { name, run, file } = await fixture(t)
  const prefs = createPreferencesService(createJsonStorage(name))
  await prefs.get()
  await run('add', draft)
  const before = await fs.readFile(file)
  await prefs.restart()
  await prefs.reset()
  assert.deepEqual(await fs.readFile(file), before)
})

test('dictionary IPC rejects widget, subframe, navigation and malformed payloads before dispatch', async () => {
  const handlers = new Map()
  const url = 'file:///app/index.html'
  const sender = { mainFrame: { url }, isDestroyed: () => false, getURL: () => url }
  const event = { sender, senderFrame: sender.mainFrame }
  let calls = 0
  const cleanup = registerDictionary({
    handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name),
  }, sender, url, { run() { calls++; throw Error('private details') } })
  const add = handlers.get('dictionary:add')
  for (const bad of [{ ...event, sender: {} }, { ...event, senderFrame: { url } }]) {
    assert.equal((await add(bad, draft)).code, 'denied')
  }
  sender.mainFrame.url = 'file:///widget.html'
  assert.equal((await add(event, draft)).code, 'denied')
  sender.mainFrame.url = url
  const cyclic = { ...draft }
  cyclic.phrase = cyclic
  for (const args of [[cyclic], [draft, 1], [{ ...draft, enabled: 'yes' }], [null]]) {
    assert.equal((await add(event, ...args)).code, 'payload')
  }
  assert.equal(calls, 0)
  assert.deepEqual(await add(event, draft), { ok: false, code: 'unavailable' })
  assert.equal(calls, 1)
  cleanup()
  assert.equal(handlers.size, 0)
})
