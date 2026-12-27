import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { registerShortcuts, sendStatus } from '../desktop/shortcuts/ipc.cjs'

function setup() {
  const url = 'file:///fixture/dist/index.html'
  const calls = []
  const handlers = new Map()
  const contents = {
    mainFrame: { url }, getURL: () => url, isDestroyed: () => false,
    send: (...args) => calls.push(args),
  }
  const event = { sender: contents, senderFrame: contents.mainFrame }
  const manager = { status: () => ({ revision: 1 }), stop: id => calls.push(['stop', id]) }
  const preferences = {
    configureShortcut: async (...args) => {
      calls.push(args)
      return manager.status()
    },
    enterTemporary: async () => calls.push(['temporary']),
  }
  const cleanup = registerShortcuts({
    handle: (channel, handler) => handlers.set(channel, handler),
    removeHandler: channel => handlers.delete(channel),
  }, contents, url, preferences, manager)
  const invoke = (name, ...args) => handlers.get('shortcuts:' + name)(event, ...args)
  return { calls, contents, event, handlers, cleanup, invoke, url }
}

test('shortcut IPC exposes only named operations and unregisters its handlers', async () => {
  const { invoke, calls, handlers, cleanup } = setup()
  assert.deepEqual([...handlers.keys()], ['shortcuts:getStatus', 'shortcuts:enable', 'shortcuts:disable',
    'shortcuts:update', 'shortcuts:stop', 'shortcuts:enterTemporary', 'shortcuts:behavior'])
  assert.equal((await invoke('getStatus')).status.revision, 1)
  await invoke('update', 'Control+Shift+F8')
  await invoke('enable')
  await invoke('stop', 4)
  await invoke('disable')
  await invoke('enterTemporary')
  assert.deepEqual(calls, [['update', 'Control+Shift+F8'], ['enable', undefined],
    ['stop', 4], ['disable', undefined], ['temporary']])
  cleanup()
  assert.equal(handlers.size, 0)
})

test('shortcut IPC rejects unexpected arguments, oversized data and invalid session IDs', async () => {
  const { invoke, calls } = setup()
  for (const args of [
    ['getStatus', true], ['enable', 'Control+Shift+Space'], ['disable', {}], ['enterTemporary', true],
    ['behavior', 'invalid'], ['behavior', 'record', true], ['behavior', {}],
    ['update'], ['update', 'Control+V'], ['update', 'x'.repeat(1024)],
    ['update', 'Control+Alt+Space', 1], ['update', { activation: 'Control+Shift+F8' }],
    ['stop'], ['stop', null], ['stop', '1'], ['stop', -1], ['stop', 1.1], ['stop', Infinity],
  ]) assert.deepEqual(await invoke(...args), { ok: false, code: 'payload' })
  assert.deepEqual(calls, [])
})

test('shortcut IPC checks sender, frame, document URL and destruction on both paths', async () => {
  const { invoke, calls, event, contents, url } = setup()
  event.sender = {}
  assert.equal((await invoke('enable')).code, 'denied')
  event.sender = contents
  event.senderFrame = { url }
  assert.equal((await invoke('enable')).code, 'denied')
  event.senderFrame = contents.mainFrame
  sendStatus(contents, url, { revision: 1 })
  contents.mainFrame.url = 'file:///fixture/other'
  assert.equal((await invoke('enable')).code, 'denied')
  sendStatus(contents, url, {})
  contents.mainFrame.url = url
  contents.getURL = () => ''
  assert.equal((await invoke('enable')).code, 'denied')
  sendStatus(contents, url, {})
  contents.getURL = () => url
  contents.isDestroyed = () => true
  assert.equal((await invoke('enable')).code, 'denied')
  sendStatus(contents, url, {})
  assert.deepEqual(calls, [['shortcuts:status', { revision: 1 }]])
})

test('sandbox preload replaces duplicate subscriptions, hides IPC events and cleans up safely', () => {
  const ipcRenderer = new EventEmitter()
  const invoked = []
  ipcRenderer.invoke = (...args) => invoked.push(args)
  let api
  const contextBridge = { exposeInMainWorld(name, exposed) {
    assert.equal(name, 'voxtype')
    api = exposed.shortcuts
  } }
  runInNewContext(readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8'), {
    require(name) {
      assert.equal(name, 'electron')
      return { contextBridge, ipcRenderer }
    },
  })
  assert.deepEqual(Object.keys(api).sort(), ['behavior', 'disable', 'enable', 'enterTemporary', 'getStatus', 'stop', 'subscribe', 'update'])
  const received = []
  const callback = (...args) => received.push(args)
  const old = api.subscribe(callback)
  const current = api.subscribe(callback)
  old()
  assert.equal(ipcRenderer.listenerCount('shortcuts:status'), 1)
  ipcRenderer.emit('shortcuts:status', { sender: 'private' }, { revision: 2 })
  assert.deepEqual(received, [[{ revision: 2 }]])
  current()
  current()
  assert.equal(ipcRenderer.listenerCount('shortcuts:status'), 0)
  api.stop(7)
  api.update('Control+Alt+Space')
  assert.deepEqual(invoked, [['shortcuts:stop', 7], ['shortcuts:update', 'Control+Alt+Space']])
})
