import test from 'node:test'
import assert from 'node:assert/strict'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { registerPreferences } from '../desktop/preferences/ipc.cjs'

function setup() {
  let text = null
  const storage = {
    read: async () => text,
    async save(value) {
      text = JSON.stringify(value)
      return text
    },
  }
  const handlers = new Map()
  const url = 'file:///fixture/dist/index.html'
  const contents = { mainFrame: { url }, getURL: () => url, isDestroyed: () => false }
  const event = { sender: contents, senderFrame: contents.mainFrame }
  registerPreferences({ handle: (key, handler) => handlers.set(key, handler) }, contents, url,
    createPreferencesService(storage))
  const invoke = (action, ...args) => handlers.get('preferences:' + action)(event, ...args)
  return { handlers, event, contents, invoke, storage }
}

test('IPC only registers preferences operations and accepts a valid update', async () => {
  const { handlers, invoke } = setup()
  assert.deepEqual([...handlers.keys()], [
    'preferences:get', 'preferences:update', 'preferences:step',
    'preferences:complete', 'preferences:restart', 'preferences:reset',
  ])
  assert.equal((await invoke('get')).ok, true)
  const result = await invoke('update', { section: 'language', key: 'output', value: 'english' })
  assert.equal(result.preferences.language.output, 'english')
  assert.equal((await invoke('step', 1)).preferences.onboarding.currentStep, 1)
  assert.equal((await invoke('complete')).code, 'payload')
})

test('IPC rejects another sender, a subframe, navigation and a destroyed window', async () => {
  const { event, invoke, contents } = setup()
  event.sender = {}
  assert.equal((await invoke('get')).code, 'denied')
  event.sender = contents
  event.senderFrame = { ...contents.mainFrame }
  assert.equal((await invoke('get')).code, 'denied')
  event.senderFrame = contents.mainFrame
  event.senderFrame.url = 'file:///fixture/other.html'
  assert.equal((await invoke('get')).code, 'denied')
  event.senderFrame.url = contents.getURL()
  contents.isDestroyed = () => true
  assert.equal((await invoke('get')).code, 'denied')
})

test('IPC rejects extra arguments, large, nested and unauthorized payloads', async () => {
  const { invoke } = setup()
  const valid = { section: 'appearance', key: 'theme', value: 'light' }
  await invoke('get')
  for (const args of [
    ['get', 'unexpected'], ['reset', {}], ['complete', true], ['step', '1'], ['step', -1],
    ['update'], ['update', valid, valid], ['update', null], ['update', [valid]],
    ['update', { ...valid, path: '../other' }], ['update', { ...valid, value: 'x'.repeat(4096) }],
    ['update', { ...valid, value: { theme: 'dark' } }],
    ['update', { ...valid, key: '__proto__' }], ['update', { ...valid, section: 'constructor' }],
    ['update', { section: 'onboarding', key: 'completed', value: true }],
    ['update', { section: 'privacy', key: 'historyEnabled', value: true }],
  ]) assert.deepEqual(await invoke(...args), { ok: false, code: 'payload' })
  assert.equal((await invoke('get')).preferences.appearance.theme, 'system')
})

test('raw filesystem errors stay in main and failed loads block writes until retry', async () => {
  const { invoke, storage } = setup()
  storage.read = async () => { throw Object.assign(new Error('private file location'), { code: 'EACCES' }) }
  const result = await invoke('get')
  assert.equal(result.code, 'unavailable')
  assert.equal(result.defaults.onboarding.completed, false)
  assert.doesNotMatch(JSON.stringify(result), /private file location|EACCES/)
  assert.deepEqual(await invoke('reset'), { ok: false, code: 'unavailable' })
  storage.read = async () => null
  assert.equal((await invoke('get')).ok, true)
  storage.save = async () => { throw new Error('private file location') }
  assert.deepEqual(await invoke('step', 1), { ok: false, code: 'unavailable' })
})
