import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { registerSpeechStatus } from '../desktop/transcription/ipc.cjs'
import { createTranscription } from '../desktop/transcription/coordinator.cjs'

function fixture(service = createTranscription()) {
  const handlers = new Map()
  const ipc = {
    handle: (name, handler) => handlers.set(name, handler),
    removeHandler: name => handlers.delete(name),
  }
  const url = 'file:///fixture/dist/index.html'
  const contents = { getURL: () => url, mainFrame: { url }, isDestroyed: () => false }
  const event = { sender: contents, senderFrame: contents.mainFrame }
  const remove = registerSpeechStatus(ipc, contents, url, service)
  const invoke = (...args) => handlers.get('transcription:getStatus')(event, ...args)
  return { event, contents, handlers, invoke, remove, url }
}

test('dashboard status is the only operation, accepts zero arguments and returns no paths', async () => {
  const f = fixture()
  assert.deepEqual([...f.handlers.keys()], ['transcription:getStatus'])
  assert.deepEqual(await f.invoke(), { ok: true, status: 'engine-unavailable' })
  for (const payload of [null, 1, 'whisper-base', { command: 'start' }, new Float32Array(256)]) {
    assert.deepEqual(await f.invoke(payload), { ok: false, code: 'payload' })
  }
  f.remove()
  assert.equal(f.handlers.size, 0)
})

test('widget, foreign frame, navigation and destroyed senders cannot query speech status', async () => {
  const { event, contents, invoke, url } = fixture()
  const denied = async () => assert.deepEqual(await invoke(), { ok: false, code: 'denied' })
  event.sender = { mainFrame: { url: 'file:///fixture/dist/widget.html' } }
  await denied()
  event.sender = contents
  event.senderFrame = { url }
  await denied()
  event.senderFrame = contents.mainFrame
  contents.mainFrame.url = 'file:///fixture/dist/widget.html'
  await denied()
  contents.mainFrame.url = url
  contents.getURL = () => url + '?test'
  await denied()
  contents.getURL = () => url
  contents.isDestroyed = () => true
  await denied()
})

test('unexpected status replies and exceptions cannot disclose local data', async () => {
  for (const getStatus of [() => ({ path: 'private' }), () => 'private', () => { throw new Error('private') }]) {
    assert.deepEqual(await fixture({ getStatus }).invoke(), { ok: false, code: 'error' })
  }
})

test('dashboard preload strips arbitrary inputs and widget preload has no speech surface', () => {
  const calls = []
  const ipcRenderer = { invoke: (...args) => calls.push(args) }
  const api = {}
  const contextBridge = { exposeInMainWorld(name, value) { api[name] = value } }
  for (const file of ['preload.cjs', 'widget-preload.cjs']) {
    runInNewContext(readFileSync(new URL('../desktop/' + file, import.meta.url), 'utf8'), {
      require: () => ({ ipcRenderer, contextBridge }),
    })
  }
  assert.deepEqual(Object.keys(api.voxtype.transcription), ['getStatus'])
  api.voxtype.transcription.getStatus({ path: 'untrusted' })
  assert.deepEqual(calls, [['transcription:getStatus']])
  assert.deepEqual(Object.keys(api.voxtypeWidget).sort(), ['cancel', 'onStateChange', 'painted', 'stop'])
})

test('application sources exclude the test engine and the local runtime stays main-only', () => {
  for (const folder of ['src', 'desktop']) {
    const root = new URL('../' + folder + '/', import.meta.url)
    for (const name of readdirSync(root, { recursive: true })) {
      if (!/\.(jsx?|cjs)$/.test(name)) continue
      const source = readFileSync(new URL(name.replaceAll('\\', '/'), root), 'utf8')
      assert.doesNotMatch(source, /fakeSpeechEngine|VOXTYPE_TEST_ONLY_ENGINE|tests[\\/]fixtures/i, name)
      if (folder === 'src' || name.includes('preload')) assert.doesNotMatch(source, /\.voxtype-runtime/, name)
    }
  }
})
