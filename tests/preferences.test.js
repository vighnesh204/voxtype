import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { parsePreferences, validatePreferences } from '../desktop/preferences/schema.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { createJsonStorage } from '../desktop/preferences/storage.cjs'

const project = path.resolve(import.meta.dirname, '..')
const theme = value => ({ section: 'appearance', key: 'theme', value })

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(project, '.voxtype-test-'))
  const file = path.join(dir, 'preferences.json')
  const storage = createJsonStorage(path.basename(dir))
  const service = createPreferencesService(storage)
  t.after(async () => {
    const info = await fs.lstat(dir)
    if (info.isSymbolicLink()) {
      await fs.unlink(dir)
      return
    }
    for (const name of ['preferences.json', 'unrelated.txt', 'original.json', 'preferences.pending']) {
      try {
        await fs.unlink(path.join(dir, name))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    await fs.rmdir(dir)
  })
  return { dir, file, service, storage }
}

test('defaults are private, independent and incomplete', () => {
  const defaults = createDefaults()
  assert.deepEqual(defaults, {
    schemaVersion: 5,
    developer: { terminology: true, naming: true, properties: true, routes: true, status: true },
    formatting: { dictionary: true, whitespace: true, fillers: true, repetition: true, capitalization: true, punctuation: true },
    shortcuts: { enabled: false, activation: 'Control+Shift+Space', mode: 'toggle', behavior: 'preview' },
    onboarding: { completed: false, currentStep: 0 },
    appearance: { theme: 'system', sidebarCollapsed: false },
    language: { input: 'auto', output: 'preserve' },
    writing: { mode: 'natural' },
    privacy: { historyEnabled: false, audioRetention: false },
  })
  defaults.language.input = 'english'
  assert.equal(createDefaults().language.input, 'auto')
})

test('v1 migration keeps preferences and waits for a real change before writing v5', async t => {
  const { file, service, storage } = await fixture(t)
  const legacy = {
    schemaVersion: 1,
    onboarding: { completed: true, currentStep: 3 },
    appearance: { theme: 'dark', sidebarCollapsed: true },
    language: { input: 'hinglish', output: 'english' },
    writing: { mode: 'developer' },
    privacy: { historyEnabled: false, audioRetention: false },
  }
  const text = JSON.stringify(legacy)
  await fs.writeFile(file, text)
  const migrated = await service.get()
  assert.deepEqual(migrated, { ...createDefaults(), ...legacy, schemaVersion: 5 })
  assert.equal(await storage.read(), text)
  await service.update(theme('light'))
  migrated.appearance.theme = 'light'
  assert.deepEqual(JSON.parse(await storage.read()), migrated)
  for (const patch of [{ shortcuts: { ...migrated.shortcuts, enabled: true } }, { language: null }, { extra: true }]) {
    assert.throws(() => parsePreferences(JSON.stringify({ ...legacy, ...patch })), { code: 'invalid' })
  }
})

test('missing directory or file loads defaults without writing until a real change', async t => {
  const { dir, service, storage } = await fixture(t)
  await fs.rmdir(dir)
  assert.deepEqual(await service.get(), createDefaults())
  await service.update(theme('system'))
  assert.equal(await storage.read(), null)
  await service.step(1)
  assert.equal(parsePreferences(await storage.read()).onboarding.currentStep, 1)
})

test('schema rejects unknown fields, invalid types, unsafe privacy values and inconsistent steps', () => {
  const valid = createDefaults()
  for (const patch of [
    { schemaVersion: '1' }, { unknown: true }, { writing: null }, { appearance: [] },
    { appearance: { theme: 'blue', sidebarCollapsed: false } },
    { language: { input: 'auto', output: 'hinglish' } },
    { language: { ...valid.language, extra: true } },
    { privacy: { ...valid.privacy, historyEnabled: true } },
    { privacy: { ...valid.privacy, audioRetention: true } },
    { onboarding: { currentStep: 4, completed: false } },
    { onboarding: { currentStep: 1, completed: true } },
  ]) assert.throws(() => validatePreferences({ ...valid, ...patch }), { code: 'invalid' })
})

test('changes to every editable preference survive reopening', async t => {
  const { service, storage } = await fixture(t)
  const original = await service.get()
  original.privacy.historyEnabled = true
  await service.update(theme('dark'))
  await service.update({ section: 'appearance', key: 'sidebarCollapsed', value: true })
  await service.update({ section: 'language', key: 'input', value: 'hinglish' })
  await service.update({ section: 'language', key: 'output', value: 'roman-hinglish' })
  await service.update({ section: 'writing', key: 'mode', value: 'developer' })
  const restored = await createPreferencesService(storage).get()
  assert.deepEqual(restored.appearance, { theme: 'dark', sidebarCollapsed: true })
  assert.deepEqual(restored.language, { input: 'hinglish', output: 'roman-hinglish' })
  assert.equal(restored.writing.mode, 'developer')
  assert.deepEqual(restored.privacy, createDefaults().privacy)
})

test('invalid updates and invalid full snapshots leave a valid file unchanged', async t => {
  const { service, storage } = await fixture(t)
  await service.get()
  await service.update(theme('dark'))
  const before = await storage.read()
  await assert.rejects(service.update(theme('neon')), { code: 'payload' })
  await assert.rejects(service.update({ section: 'privacy', key: 'audioRetention', value: true }))
  await assert.rejects(storage.save({ ...createDefaults(), secret: 'invalid' }, before))
  assert.equal(await storage.read(), before)
})

for (const [name, text, code] of [
  ['corrupt JSON', '{broken', 'invalid'],
  ['unsupported version', '{"schemaVersion":6}', 'unsupported'],
  ['invalid preference values', JSON.stringify({ ...createDefaults(), writing: { mode: 'other' } }), 'invalid'],
  ['oversize file', ' '.repeat(8193), 'invalid'],
]) {
  test(name + ' is preserved until the user restores a compatible file', async t => {
    const { file, service } = await fixture(t)
    await fs.writeFile(file, text)
    await assert.rejects(service.get(), { code })
    await assert.rejects(service.update(theme('light')), { code: 'unavailable' })
    await assert.rejects(service.reset(), { code: 'unavailable' })
    assert.equal(await fs.readFile(file, 'utf8'), text)
    await fs.writeFile(file, JSON.stringify(createDefaults()))
    assert.deepEqual(await service.get(), createDefaults())
  })
}

test('onboarding resumes, enforces adjacent steps and only finishes from the summary', async t => {
  const { storage, service } = await fixture(t)
  await service.get()
  await assert.rejects(service.complete(), { code: 'payload' })
  await assert.rejects(service.step(2), { code: 'payload' })
  await service.step(1)
  await service.update({ section: 'language', key: 'input', value: 'hindi' })
  await service.step(2)
  const resumed = createPreferencesService(storage)
  assert.deepEqual((await resumed.get()).onboarding, { completed: false, currentStep: 2 })
  await resumed.step(1)
  await resumed.step(2)
  await resumed.step(3)
  await resumed.complete()
  assert.equal((await createPreferencesService(storage).get()).onboarding.completed, true)
  await assert.rejects(resumed.step(2), { code: 'payload' })
  const restarted = await resumed.restart()
  assert.deepEqual(restarted.onboarding, createDefaults().onboarding)
  assert.equal(restarted.language.input, 'hindi')
})

test('reset reopens setup and touches only the preferences file', async t => {
  const { service, dir, storage } = await fixture(t)
  const sibling = path.join(dir, 'unrelated.txt')
  await fs.writeFile(sibling, 'keep')
  await service.get()
  await service.update(theme('dark'))
  for (const step of [1, 2, 3]) await service.step(step)
  await service.complete()
  assert.deepEqual(await service.reset(), createDefaults())
  assert.deepEqual(parsePreferences(await storage.read()), createDefaults())
  assert.equal(await fs.readFile(sibling, 'utf8'), 'keep')
})

test('rapid changes serialize without overlapping writes or losing other fields', async t => {
  const { storage } = await fixture(t)
  let active = false
  let writes = 0
  const service = createPreferencesService({
    read: storage.read,
    async save(...args) {
      assert.equal(active, false)
      active = true
      writes++
      const text = await storage.save(...args)
      active = false
      return text
    },
  })
  await service.get()
  await Promise.all([
    service.update(theme('dark')), service.update(theme('light')),
    service.update({ section: 'writing', key: 'mode', value: 'professional' }),
    service.update(theme('system')), service.update(theme('dark')), service.update(theme('dark')),
  ])
  assert.equal(writes, 5)
  const restored = await service.get()
  assert.equal(restored.appearance.theme, 'dark')
  assert.equal(restored.writing.mode, 'professional')
})

test('failed atomic replacement keeps the summary incomplete and permits retry', async t => {
  const { dir, service, storage } = await fixture(t)
  await service.get()
  for (const step of [1, 2, 3]) await service.step(step)
  const before = await storage.read()
  const rename = t.mock.method(fs, 'rename', async () => {
    throw Object.assign(new Error('write denied'), { code: 'EACCES' })
  })
  await assert.rejects(service.complete(), { code: 'EACCES' })
  rename.mock.restore()
  assert.equal(await storage.read(), before)
  assert.deepEqual(await fs.readdir(dir), ['preferences.json'])
  assert.equal((await service.complete()).onboarding.completed, true)
})

test('external changes after a successful load cannot be overwritten on reset', async t => {
  const { file, service } = await fixture(t)
  await service.get()
  await service.update(theme('dark'))
  const replacement = '{"schemaVersion":4}'
  await fs.writeFile(file, replacement)
  await assert.rejects(service.reset(), { code: 'changed' })
  assert.equal(await fs.readFile(file, 'utf8'), replacement)
})

test('two separate writers cannot replace the same snapshot concurrently', async t => {
  const { service, dir, storage } = await fixture(t)
  const other = createPreferencesService(createJsonStorage(path.basename(dir)))
  await Promise.all([service.get(), other.get()])
  const results = await Promise.allSettled([service.update(theme('light')), other.update(theme('dark'))])
  const succeeded = results.filter(result => result.status === 'fulfilled')
  assert.equal(succeeded.length, 1)
  const failed = results.find(result => result.status === 'rejected')
  assert.ok(['changed', 'pending'].includes(failed.reason.code))
  assert.deepEqual(parsePreferences(await storage.read()), succeeded[0].value)
  assert.deepEqual(await fs.readdir(dir), ['preferences.json'])
})

test('an interrupted staging file is never used as preferences or silently removed', async t => {
  const { service, dir, storage } = await fixture(t)
  await service.get()
  await service.step(1)
  const pending = path.join(dir, 'preferences.pending')
  await fs.writeFile(pending, 'partial')
  assert.equal((await service.get()).onboarding.currentStep, 1)
  await assert.rejects(service.step(2), { code: 'pending' })
  assert.equal(await fs.readFile(pending, 'utf8'), 'partial')
  assert.equal(parsePreferences(await storage.read()).onboarding.currentStep, 1)
})

test('the adapter rejects paths and traversal in place of fixture names', () => {
  for (const bad of ['..', '../escape', '.voxtype-data', 'C:/other', '.voxtype-test-a/../b', null]) {
    assert.throws(() => createJsonStorage(bad), { code: 'unsafe' })
  }
})

test('a junction or directory symlink is rejected on both read and write', async t => {
  const target = await fixture(t)
  const linked = await fixture(t)
  await fs.rmdir(linked.dir)
  await fs.symlink(target.dir, linked.dir, 'junction')
  await assert.rejects(linked.storage.read(), { code: 'unsafe' })
  await assert.rejects(linked.storage.save(createDefaults(), null), { code: 'unsafe' })
  assert.deepEqual(await fs.readdir(target.dir), [])
})

test('linked preference files are rejected and their originals remain intact', async t => {
  const { dir, file, storage } = await fixture(t)
  const original = path.join(dir, 'original.json')
  await fs.writeFile(original, 'keep')
  await fs.link(original, file)
  await assert.rejects(storage.read(), { code: 'unsafe' })
  await assert.rejects(storage.save(createDefaults(), null), { code: 'unsafe' })
  assert.equal(await fs.readFile(original, 'utf8'), 'keep')
})
