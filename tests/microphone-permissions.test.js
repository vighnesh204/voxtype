import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { installMicrophone } from '../desktop/microphone.cjs'
import { createShortcutManager } from '../desktop/shortcuts/manager.cjs'
import { defaultShortcut } from '../src/core/shortcuts.js'

function setup() {
  const entryURL = 'file:///fixture/dist/index.html'
  const sent = []
  const contents = Object.assign(new EventEmitter(), {
    mainFrame: { url: entryURL }, getURL: () => entryURL,
    isDestroyed: () => false, send: (...args) => sent.push(args),
  })
  const window = Object.assign(new EventEmitter(), {
    webContents: contents, isVisible: () => true, isMinimized: () => false, isFocused: () => true,
  })
  const event = { sender: contents, senderFrame: contents.mainFrame }
  const handlers = new Map()
  const session = {
    setPermissionRequestHandler(fn) { this.request = fn },
    setPermissionCheckHandler(fn) { this.check = fn },
  }
  let press
  let time = 0
  const mic = installMicrophone({
    session, entryURL, window, clock: { performance: { now: () => time }, setTimeout() {}, clearTimeout() {} },
    widget: { open: async () => true, visible: () => true, finish() {}, update() {} },
    ipcMain: { handle: (key, fn) => handlers.set(key, fn) },
    previewActive: () => Boolean(manager.status().previewId),
  })
  const manager = createShortcutManager({
    isReady: () => true, canPreview: () => !mic.busy(),
    adapter: { register(key, callback) { press = callback; return true }, unregister() {} },
  })
  manager.restore({ ...defaultShortcut, enabled: true })
  const invoke = (name, ...args) => handlers.get('microphone:' + name)(event, ...args)
  const common = { requestingUrl: entryURL, isMainFrame: true, securityOrigin: 'file://' }
  function request(details = {}, permission = 'media', sender = contents) {
    let allowed
    session.request(sender, permission, result => { allowed = result }, { ...common, mediaTypes: ['audio'], ...details })
    return allowed
  }
  const check = (patch = {}, origin = 'file:///') =>
    session.check(contents, 'media', origin, { ...common, mediaType: 'audio', ...patch })
  return { invoke, request, check, event, window, contents, sent, manager, press, expire: () => { time += 10001 } }
}

test('preload requires recent user activation in a visible focused document and strips interrupt events', async () => {
  const ipcRenderer = new EventEmitter()
  const calls = []
  ipcRenderer.invoke = (...args) => calls.push(args)
  const document = { hidden: false, hasFocus: () => true }
  const navigator = { userActivation: { isActive: false } }
  let mic
  const contextBridge = { exposeInMainWorld: (_, bridge) => { mic = bridge.microphone } }
  runInNewContext(readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8'), {
    document, navigator, require: () => ({ contextBridge, ipcRenderer }),
  })
  mic.begin()
  navigator.userActivation.isActive = true
  document.hidden = true
  mic.begin()
  document.hidden = false
  document.hasFocus = () => false
  mic.begin()
  assert.deepEqual(calls, [])
  document.hasFocus = () => true
  mic.begin()
  mic.acquired(2)
  mic.end(2)
  assert.deepEqual(calls, [['microphone:begin'], ['microphone:acquired', 2], ['microphone:end', 2]])
  const received = []
  const remove = mic.onInterrupt((...args) => received.push(args))
  ipcRenderer.emit('microphone:interrupt', { private: true }, 2)
  remove()
  assert.deepEqual(received, [[2]])
  assert.equal(ipcRenderer.listenerCount('microphone:interrupt'), 0)
})

test('grant is scoped to one audio request and closes on acquisition, expiry or cancellation', async () => {
  const { invoke, check, request, expire } = setup()
  assert.equal(check(), false)
  assert.equal(request(), false)
  const id = await invoke('begin')
  assert.equal(check(), true)
  assert.equal(request(), true)
  assert.equal(request(), false)
  assert.equal(invoke('acquired', id), true)
  assert.equal(check(), false)
  invoke('end', id)
  const next = await invoke('begin')
  assert.ok(next > id)
  invoke('end', id)
  assert.equal(check(), true)
  expire()
  assert.equal(invoke('acquired', next), false)
  assert.equal(request(), false)
  assert.equal(check(), false)
  invoke('end', next)
  invoke('end', await invoke('begin'))
  assert.equal(request(), false)
})

test('camera, mixed, ambiguous, display and unrelated permissions are rejected', async () => {
  const { request, check, invoke } = setup()
  await invoke('begin')
  for (const mediaTypes of [['video'], ['audio', 'video'], [], undefined, ['audio', 'audio'], ['unknown']]) {
    assert.equal(request({ mediaTypes }), false)
  }
  for (const mediaType of ['video', 'unknown', undefined]) assert.equal(check({ mediaType }), false)
  for (const type of ['display-capture', 'notifications', 'clipboard-read', 'unknown']) {
    assert.equal(request({}, type), false)
  }
  assert.equal(request(), true)
})

test('rejects wrong IPC sender, subframe, extra arguments and untrusted permission origins', async () => {
  const { request, check, event, contents, window, invoke } = setup()
  event.sender = {}
  assert.equal(await invoke('begin'), null)
  event.sender = contents
  event.senderFrame = { ...contents.mainFrame }
  assert.equal(await invoke('begin'), null)
  event.senderFrame = contents.mainFrame
  assert.equal(invoke('begin', {}), null)
  window.isFocused = () => false
  assert.equal(await invoke('begin'), null)
  window.isFocused = () => true
  const id = await invoke('begin')
  assert.ok(id)
  invoke('end', id, 1)
  assert.equal(await invoke('begin'), null)
  assert.equal(invoke('acquired', String(id)), false)
  assert.equal(request({}, 'media', {}), false)
  for (const patch of [{ isMainFrame: false }, { requestingUrl: 'file:///other.html' },
    { requestingUrl: undefined }, { securityOrigin: 'https://example.invalid' }, { embeddingOrigin: 'file://' }]) {
    assert.equal(request(patch), false)
    assert.equal(check(patch), false)
  }
  assert.equal(check({}, 'https://example.invalid'), false)
  contents.mainFrame = { ...contents.mainFrame }
  assert.equal(request(), false)
})

test('preview callback and a microphone test exclude each other in main', async () => {
  const { invoke, manager, press } = setup()
  const id = await invoke('begin')
  press()
  assert.equal(manager.status().previewId, null)
  invoke('end', id)
  press()
  assert.ok(manager.status().previewId)
  assert.equal(await invoke('begin'), null)
  manager.shutdown()
})

test('window interruption revokes access immediately and reload drops stale ownership', async () => {
  for (const signal of ['hide', 'minimize', 'close']) {
    const { invoke, contents, sent, window, request } = setup()
    const id = await invoke('begin')
    window.emit(signal)
    assert.deepEqual(sent, [['microphone:interrupt', id]])
    assert.equal(request(), false)
    assert.equal(invoke('acquired', id), false)
    contents.emit('did-start-loading')
    assert.ok(await invoke('begin') > id)
  }
})
