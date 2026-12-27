import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { installMicrophone } from '../desktop/microphone.cjs'
import { createTranscription } from '../desktop/transcription/coordinator.cjs'
import { createDictation, modelId } from '../desktop/transcription/dictation.cjs'
import { fakeSpeechEngine } from './fixtures/fakeSpeechEngine.cjs'
import { registerSpeechStatus } from '../desktop/transcription/ipc.cjs'
import { createShortcutManager } from '../desktop/shortcuts/manager.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { parsePreferences } from '../desktop/preferences/schema.cjs'

async function fixture(behavior = 'preview', dictation) {
  let now = 1000
  let key
  const sent = []
  const rendered = []
  const timers = new Map()
  const clock = {
    performance: { now: () => now },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn },
    clearTimeout: fn => timers.delete(fn),
  }
  const url = 'file:///fixture/dist/index.html'
  const contents = Object.assign(new EventEmitter(), {
    mainFrame: { url }, getURL: () => url, isDestroyed: () => false,
    send: (...args) => sent.push(args),
    setBackgroundThrottling(allowed) { this.throttled = allowed },
  })
  const window = Object.assign(new EventEmitter(), {
    webContents: contents, isVisible() { return !this.minimized }, isMinimized() { return !!this.minimized },
    isFocused: () => true, granted: true, destroy() { this.closed = true },
  })
  const widget = {
    async open(id, phase = 'requesting') { this.id = id; rendered.push([id, phase]); return true },
    visible(id) { return id === this.id },
    finish(id, reason) { this.id = null; rendered.push([id, reason]) },
    update: (...args) => rendered.push(args),
    level: (...args) => rendered.push(args),
  }
  const session = {
    setPermissionCheckHandler(fn) { this.check = fn },
    setPermissionRequestHandler(fn) { this.request = fn },
  }
  const handlers = new Map()
  const event = { sender: contents, senderFrame: contents.mainFrame }
  const invoke = (name, ...args) => handlers.get('microphone:' + name)(event, ...args)
  const mic = installMicrophone({
    session, widget, window, clock, entryURL: url, dictation,
    permissionGranted: () => window.granted,
    previewActive: () => !!manager.status().previewId,
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
  })
  const manager = createShortcutManager({
    recording: mic, isReady: () => true, canPreview: () => !mic.busy(),
    adapter: { register(_key, fn) { key = fn; return true }, unregister() { key = null } },
  })
  const defaults = createDefaults()
  defaults.shortcuts = { ...defaults.shortcuts, enabled: true, behavior }
  let saved = JSON.stringify(defaults)
  const preferences = createPreferencesService({
    read: async () => saved,
    save: async value => { saved = JSON.stringify(value); return saved },
  }, manager)
  await preferences.get()
  function request() {
    let allowed
    session.request(contents, 'media', value => { allowed = value }, {
      isMainFrame: true, requestingUrl: url, mediaTypes: ['audio'], securityOrigin: 'file://',
    })
    return allowed
  }
  function capture(id) {
    assert.equal(request(), true)
    assert.equal(invoke('acquired', id), true)
    assert.equal(invoke('phase', id, 'capturing'), true)
  }
  async function complete(reason = 'ok') {
    const id = await invoke('begin')
    capture(id)
    invoke('phase', id, 'finalizing')
    invoke('end', id, reason)
  }
  async function arm() {
    await complete()
    await preferences.configureShortcut('behavior', 'record')
    assert.equal(manager.status().armed, true)
  }
  async function press(ms = 1000) {
    now += ms
    key()
    await new Promise(resolve => setImmediate(resolve))
  }
  return { manager, mic, window, contents, widget, sent, rendered, timers, preferences, request, invoke,
    arm, complete, press, capture, handlers, saved: () => JSON.parse(saved) }
}

test('authorized dashboard handoff reaches a synthetic engine and real review worker once', async () => {
  let calls = 0
  const prefs = createDefaults()
  prefs.onboarding = { completed: true, currentStep: 3 }
  prefs.writing.mode = 'developer'
  const engine = fakeSpeechEngine({
    transcribe({ sessionId, requestId, modelId }) {
      calls++
      return { sessionId, requestId, modelId, text: 'use effect aur sync pad' }
    },
  })
  const dictation = createDictation({
    transcription: createTranscription({ engine, modelId }),
    snapshot: () => prefs, progress() {},
    vocabulary: async () => [{ phrase: 'sync pad', replacement: 'SyncPad', enabled: true }],
  })
  const f = await fixture('preview', dictation)
  const id = await f.invoke('beginDictation')
  f.capture(id)
  f.invoke('phase', id, 'finalizing')
  const submit = f.handlers.get('microphone:submit')
  const pcm = new Float32Array(16000).fill(0.2)
  assert.equal(await submit({ sender: {}, senderFrame: f.contents.mainFrame }, id, pcm), false)
  const response = await f.invoke('submit', id, pcm)
  assert.equal(response.result.text, 'use effect aur sync pad')
  assert.equal(response.result.formattedText, 'useEffect aur SyncPad')
  assert.equal(pcm.byteLength, 0)
  assert.equal(await f.invoke('submit', id, new Float32Array(16000)), false)
  assert.equal(calls, 1)
  assert.equal(f.mic.busy(), false)
  assert.equal(f.mic.canArm(), false)
})

test('only an authorized finalized dictation accepts PCM, exactly once', async () => {
  let calls = 0
  const gate = Promise.withResolvers()
  const f = await fixture('preview', {
    prepare: async () => ({}),
    async submit(id, pcm, settings, signal) {
      calls++
      await gate.promise
      return { phase: 'completed', result: { text: 'late' } }
    },
  })
  const samples = () => new Float32Array(16000).fill(0.1)
  const testId = await f.invoke('begin')
  f.capture(testId)
  f.invoke('phase', testId, 'finalizing')
  assert.equal(await f.invoke('submit', testId, samples()), false)
  f.invoke('end', testId)
  const id = await f.invoke('beginDictation')
  f.capture(id)
  assert.equal(await f.invoke('submit', id, samples()), false)
  f.invoke('phase', id, 'finalizing')
  assert.equal(await f.invoke('submit', testId, samples()), false)
  assert.equal(await f.invoke('submit', id, new Float32Array(1440001)), false)
  const input = samples()
  const pending = f.invoke('submit', id, input)
  assert.equal(await f.invoke('submit', id, samples()), false)
  assert.equal(await f.invoke('begin'), null)
  f.mic.suspend()
  gate.resolve()
  assert.deepEqual(await pending, { phase: 'cancelled' })
  assert.equal(calls, 1)
  assert.ok(input.every(value => value === 0))
  assert.equal(f.mic.canArm(), false)
})

test('unavailable dictation cannot open a microphone permission window', async () => {
  const f = await fixture('preview', { prepare: async () => null })
  assert.equal(await f.invoke('beginDictation'), null)
  assert.equal(f.request(), false)
  assert.equal(f.mic.busy(), false)
})

test('v2 opt-in migrates to preview only and rejects injected recording behavior', () => {
  const value = createDefaults()
  value.schemaVersion = 2
  delete value.formatting
  delete value.developer
  value.shortcuts = { enabled: true, activation: 'Control+Alt+Space', mode: 'toggle' }
  assert.deepEqual(parsePreferences(JSON.stringify(value)).shortcuts, { ...value.shortcuts, behavior: 'preview' })
  value.shortcuts.behavior = 'record'
  assert.throws(() => parsePreferences(JSON.stringify(value)), { code: 'invalid' })
  assert.equal(createDefaults().shortcuts.behavior, 'preview')
})

test('renderer phase claims alone cannot qualify as a successful microphone test', async () => {
  const f = await fixture()
  const id = await f.invoke('begin')
  assert.equal(f.invoke('acquired', id), false)
  assert.equal(f.invoke('phase', id, 'capturing'), false)
  assert.equal(f.invoke('phase', id, 'finalizing'), false)
  f.invoke('end', id, 'ok')
  assert.equal(f.mic.canArm(), false)
  assert.deepEqual(f.rendered.at(-1), [id, 'processing'])
})

test('previous shortcut stays a preview and only a successful test permits explicit consent', async () => {
  const f = await fixture()
  await f.press()
  assert.ok(f.manager.status().previewId)
  assert.equal(f.mic.busy(), false)
  assert.deepEqual(f.rendered, [])
  f.manager.stop(f.manager.status().previewId)
  await f.complete('silent')
  const result = await f.preferences.configureShortcut('behavior', 'record')
  assert.equal(result.error, 'test')
  assert.equal(f.saved().shortcuts.behavior, 'preview')
  await f.complete()
  assert.equal(f.manager.status().tested, true)
  assert.equal(f.manager.status().armed, false)
  f.window.granted = false
  assert.equal((await f.preferences.configureShortcut('behavior', 'record')).error, 'test')
  f.manager.shutdown()
})

test('a saved recording preference cannot start the microphone after launch or after a test alone', async () => {
  const f = await fixture('record')
  assert.deepEqual(f.sent, [])
  await f.press()
  assert.equal(f.rendered[0][1], 'setup')
  assert.equal(f.request(), false)
  await f.complete()
  await f.press()
  assert.deepEqual(f.sent, [])
  assert.equal(f.manager.status().armed, false)
})

test('recording waits for widget visibility and fails closed on failed display or missing current permission', async () => {
  const f = await fixture()
  await f.arm()
  const pending = Promise.withResolvers()
  f.widget.open = () => pending.promise
  await f.press()
  assert.equal(f.request(), false)
  assert.deepEqual(f.sent, [])
  pending.resolve(false)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(f.mic.busy(), false)
  assert.deepEqual(f.sent, [])
  f.window.granted = false
  await f.press()
  assert.equal(f.manager.status().armed, false)
  assert.equal(f.request(), false)
})

test('authorized minimized capture uses a visible indicator, debounces and stops only once', async () => {
  const f = await fixture()
  await f.arm()
  f.window.minimized = true
  await f.press()
  const [command, id] = f.sent[0]
  assert.equal(command, 'microphone:shortcut')
  f.capture(id)
  f.window.emit('minimize')
  assert.equal(f.contents.throttled, false)
  await f.press(100)
  assert.equal(f.sent.length, 1)
  f.mic.control(id - 1, 'stop')
  await f.press()
  f.mic.control(id, 'stop')
  assert.deepEqual(f.sent.slice(1), [['microphone:stop', id]])
  assert.equal(f.invoke('phase', id, 'finalizing'), true)
  assert.equal(f.invoke('end', id, 'silent'), true)
  assert.equal(f.invoke('end', id, 'ok'), false)
  assert.equal(f.contents.throttled, true)
  assert.deepEqual(f.rendered.at(-1), [id, 'silent'])
  assert.equal(f.timers.size, 0)
})

test('manual minimize cancels even with an operational widget, duplicate and late controls do nothing', async () => {
  const f = await fixture()
  const id = await f.invoke('begin')
  f.capture(id)
  f.window.minimized = true
  f.window.emit('minimize')
  f.mic.control(id, 'cancel')
  f.mic.control(id, 'stop')
  assert.deepEqual(f.sent, [['microphone:interrupt', id]])
  assert.equal(f.widget.id, id)
  f.invoke('end', id, 'ok')
  assert.equal(f.widget.id, null)
  assert.equal(f.manager.status().tested, false)
  assert.equal(f.mic.busy(), false)
})

for (const scenario of ['widget loss', 'disable', 'reset', 'suspend', 'close']) {
  test(scenario + ' aborts a shortcut capture and rejects subsequent media requests', async () => {
    const f = await fixture()
    await f.arm()
    await f.press()
    const id = f.sent[0][1]
    f.capture(id)
    if (scenario === 'widget loss') f.mic.control(id, 'cancel')
    if (scenario === 'disable') await f.preferences.configureShortcut('disable')
    if (scenario === 'reset') await f.preferences.reset()
    if (scenario === 'suspend') f.mic.suspend()
    if (scenario === 'close') f.window.emit('close')
    assert.deepEqual(f.sent.at(-1), ['microphone:interrupt', id])
    assert.equal(f.request(), false)
    f.invoke('end', id, 'cancelled')
    assert.equal(f.timers.size, 0)
    if (['disable', 'reset'].includes(scenario)) {
      assert.equal(f.saved().shortcuts.behavior, 'preview')
      assert.equal(f.manager.status().armed, false)
    }
    f.mic.dispose()
    assert.equal(f.handlers.size, 0)
    assert.equal(f.contents.eventNames().length, 0)
  })
}

test('unavailable speech status leaves manual and authorized shortcut capture feedback intact', async () => {
  const f = await fixture()
  const service = createTranscription()
  const remove = registerSpeechStatus({
    handle: (name, fn) => f.handlers.set(name, fn),
    removeHandler: name => f.handlers.delete(name),
  }, f.contents, f.contents.getURL(), service)
  await f.arm()
  assert.deepEqual(f.rendered.at(-1), [1, 'ok'])
  await f.press()
  const id = f.sent[0][1]
  f.capture(id)
  const status = await f.handlers.get('transcription:getStatus')({
    sender: f.contents, senderFrame: f.contents.mainFrame,
  })
  assert.equal(status.status, 'engine-unavailable')
  assert.equal(f.widget.id, id)
  assert.equal(f.invoke('phase', id, 'finalizing'), true)
  assert.equal(f.invoke('end', id, 'ok'), true)
  assert.deepEqual(f.rendered.at(-1), [id, 'ok'])
  assert.deepEqual(f.sent, [['microphone:shortcut', id]])
  assert.equal(service.getState().phase, 'idle')
  remove()
  service.dispose()
  f.mic.dispose()
  f.manager.shutdown()
})

test('main renderer crash clears active state, consent and timers without restarting', async () => {
  const f = await fixture()
  await f.arm()
  await f.press()
  f.capture(f.sent[0][1])
  f.contents.emit('render-process-gone')
  assert.equal(f.manager.status().tested, false)
  assert.equal(f.manager.status().armed, false)
  assert.equal(f.widget.id, null)
  assert.equal(f.timers.size, 0)
  assert.equal(f.mic.busy(), false)
})

test('main watchdog stops at 90 seconds and closes a nonresponsive capture owner as a last resort', async () => {
  const f = await fixture()
  const id = await f.invoke('begin')
  f.capture(id)
  const fire = ms => {
    const [fn] = [...f.timers].find(([, delay]) => delay === ms)
    f.timers.delete(fn)
    fn()
  }
  fire(90000)
  assert.deepEqual(f.sent.at(-1), ['microphone:stop', id])
  fire(1800)
  assert.deepEqual(f.sent.at(-1), ['microphone:interrupt', id])
  fire(2000)
  assert.equal(f.window.closed, true)
})
