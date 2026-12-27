import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { createWidget } from '../desktop/widget/manager.cjs'
import { widgetBounds } from '../desktop/widget/positioning.cjs'

const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }
const left = { id: 2, workArea: { x: -1600, y: -300, width: 1560, height: 900 } }

function fixture() {
  let time = 0
  const timers = new Set()
  const clock = {
    performance: { now: () => time },
    setInterval(fn) { timers.add(fn); return fn },
    clearInterval: fn => timers.delete(fn),
    setTimeout(fn) { timers.add(fn); return fn },
    clearTimeout: fn => timers.delete(fn),
  }
  const ipcMain = new EventEmitter()
  const windows = []
  const actions = []
  const failures = []
  const messages = []
  const screen = Object.assign(new EventEmitter(), {
    calls: 0, displays: [primary, left],
    getPrimaryDisplay: () => primary,
    getCursorScreenPoint() { this.calls++; return { x: -450, y: 20 } },
    getDisplayNearestPoint: () => left,
    getAllDisplays() { return this.displays },
  })
  class FakeWindow extends EventEmitter {
    constructor(options) {
      super()
      this.options = options
      this.hidden = true
      this.webContents = Object.assign(new EventEmitter(), {
        isDestroyed: () => !!this.dead,
        setWindowOpenHandler: fn => { this.allow = fn },
        getURL: () => this.url,
        send: (name, value) => { assert.equal(name, 'widget:state'); messages.push(value) },
      })
      windows.push(this)
    }
    removeMenu() { this.noMenu = true }
    setBounds(bounds) { this.bounds = bounds }
    async loadFile(file) {
      this.url = pathToFileURL(file).href
      this.webContents.mainFrame = { url: this.url }
    }
    isAlwaysOnTop() { return true }
    isVisible() { return !this.hidden }
    isMinimized() { return false }
    isDestroyed() { return !!this.dead }
    showInactive() { this.hidden = false }
    hide() { this.hidden = true; this.emit('hide') }
    destroy() { this.dead = true; this.emit('closed') }
  }
  const widget = createWidget({
    BrowserWindow: FakeWindow, ipcMain, session: {}, screen, clock,
    action: (...args) => actions.push(args), failed: id => failures.push(id),
  })
  const panel = () => windows.at(-1)
  const event = () => ({ sender: panel().webContents, senderFrame: panel().webContents.mainFrame })
  const emit = (name, ...args) => ipcMain.emit('widget:' + name, event(), ...args)
  const paint = () => {
    const { id, revision } = messages.at(-1)
    emit('painted', id, revision)
  }
  async function open(id = 1) {
    const result = widget.open(id)
    emit('ready')
    paint()
    assert.equal(await result, true)
  }
  return { widget, windows, timers, actions, failures, screen, messages, panel, event, emit, paint, ipcMain,
    open, advance(ms) { time += ms }, watch() { timers.values().next().value() } }
}

test('hidden, sandboxed window waits for the trusted renderer, then uses showInactive exactly once', async () => {
  const f = fixture()
  const result = f.widget.open(1)
  assert.equal(f.widget.open(1), result)
  assert.equal(await f.widget.open(2), false)
  const win = f.panel()
  const options = win.options
  assert.ok(options.transparent && options.alwaysOnTop && options.skipTaskbar && win.noMenu)
  for (const key of ['show', 'frame', 'minimizable', 'resizable', 'maximizable', 'fullscreenable']) {
    assert.equal(options[key], false)
  }
  assert.match(options.webPreferences.preload, /widget-preload\.cjs$/)
  assert.ok(options.webPreferences.sandbox && options.webPreferences.contextIsolation && options.webPreferences.webSecurity)
  assert.equal(options.webPreferences.nodeIntegration, false)
  assert.equal(win.allow().action, 'deny')
  let blocked = false
  win.webContents.emit('will-navigate', { preventDefault() { blocked = true } })
  assert.ok(blocked)
  assert.equal(f.windows.length, 1)
  f.emit('ready')
  assert.equal(win.isVisible(), false)
  f.emit('painted', 1, -1)
  assert.equal(win.isVisible(), false)
  f.paint()
  assert.equal(await result, true)
  assert.equal(f.widget.visible(1), true)
  f.widget.dispose()
  assert.equal(win.dead, true)
})

test('bottom center uses display work area in DIP including negative coordinates at each scale', () => {
  for (const scaleFactor of [1, 1.25, 1.5, 1.75, 2]) {
    assert.deepEqual(widgetBounds({ ...left, scaleFactor }), { x: -980, y: 512, width: 320, height: 64 })
  }
  assert.deepEqual(widgetBounds({ workArea: { x: 30, y: 50, width: 280, height: 70 } }),
    { x: 30, y: 50, width: 280, height: 64 })
  assert.throws(() => widgetBounds({ workArea: { x: 0, y: 0, width: 10, height: 50 } }))
})

test('work area change and display removal reflow without tracking the pointer', async () => {
  const f = fixture()
  await f.open()
  f.screen.displays = [primary, { ...left, workArea: { ...left.workArea, height: 800 } }]
  f.screen.emit('display-metrics-changed')
  assert.equal(f.panel().bounds.y, 412)
  f.screen.displays = [primary]
  f.screen.emit('display-removed')
  assert.deepEqual(f.panel().bounds, widgetBounds(primary))
  assert.equal(f.screen.calls, 1)
  f.widget.dispose()
})

test('pointer lookup failure falls back to primary and a missing display fails closed', async () => {
  const f = fixture()
  f.screen.getCursorScreenPoint = () => { throw new Error() }
  await f.open()
  assert.equal(f.panel().options.x, 800)
  f.screen.displays = []
  f.screen.getPrimaryDisplay = () => null
  f.screen.emit('display-removed')
  assert.deepEqual(f.failures, [1])
  f.widget.dispose()
})

test('widget IPC denies wrong sender, subframe, URL, extra arguments, stale IDs and premature Stop', async () => {
  const f = fixture()
  await f.open()
  f.emit('stop', 1)
  f.widget.update(1, 'capturing')
  f.ipcMain.emit('widget:cancel', { ...f.event(), sender: {} }, 1)
  f.ipcMain.emit('widget:stop', { ...f.event(), senderFrame: { ...f.event().senderFrame } }, 1)
  f.emit('cancel', 1, 'extra')
  f.emit('cancel', 2)
  f.emit('stop', '1')
  f.emit('cancel', { id: 1 })
  const frame = f.event().senderFrame
  const url = frame.url
  frame.url = 'file:///other.html'
  f.emit('cancel', 1)
  frame.url = url
  assert.deepEqual(f.actions, [])
  f.emit('stop', 1)
  f.emit('cancel', 1)
  assert.deepEqual(f.actions, [[1, 'stop'], [1, 'cancel']])
  f.widget.dispose()
})

test('level IPC bounds rate, payload and in-flight count and stops when hidden', async () => {
  const f = fixture()
  await f.open()
  f.widget.update(1, 'capturing')
  f.paint()
  f.paint()
  for (const value of [-1, 1.1, Infinity, NaN, '1', new Float32Array(16)]) {
    assert.equal(f.widget.level(1, value, 0), false)
  }
  assert.equal(f.widget.level(1, 0.5, 91), false)
  assert.equal(f.widget.level(1, 0.5, 1), true)
  assert.equal(f.widget.level(1, 0.4, 1), false)
  const count = f.messages.length
  for (let i = 0; i < 100; i++) {
    f.advance(60)
    f.widget.level(1, 0.3, 2)
  }
  assert.equal(f.messages.length, count)
  for (const snapshot of f.messages) {
    assert.deepEqual(Object.keys(snapshot).sort(), ['id', 'level', 'phase', 'reason', 'revision', 'seconds'])
    assert.ok(Object.values(snapshot).every(value => !value || typeof value !== 'object'))
  }
  f.paint()
  f.widget.finish(1, 'cancelled')
  assert.equal(f.widget.level(1, 0.5, 4), false)
  assert.equal(f.messages.length, count)
  f.widget.dispose()
})

test('renderer crash, close, hide and preload failure notify the session and discard a broken window', async () => {
  for (const signal of ['render-process-gone', 'preload-error', 'closed', 'hide', 'unresponsive']) {
    const f = fixture()
    await f.open()
    const win = f.panel()
    if (signal === 'hide') win.hide()
    else if (signal === 'closed' || signal === 'unresponsive') win.emit(signal)
    else win.webContents.emit(signal)
    assert.deepEqual(f.failures, [1])
    assert.equal(f.timers.size, 0)
    await f.open(2)
    assert.equal(f.windows.length, 2)
    f.widget.dispose()
  }
})

test('display failure, missing preload handshake and stalled renderer cannot authorize capture', async () => {
  const f = fixture()
  const failed = f.widget.open(1)
  f.panel().showInactive = () => {}
  f.emit('ready')
  f.paint()
  assert.equal(await failed, false)
  const stalled = f.widget.open(2)
  f.advance(4200)
  f.watch()
  assert.equal(await stalled, false)
  await f.open(3)
  f.widget.update(3, 'capturing')
  f.advance(1600)
  f.watch()
  assert.deepEqual(f.failures, [1, 2, 3])
  f.widget.dispose()
})

test('completion shows brief feedback and repeated sessions reuse a single window without listener growth', async () => {
  const f = fixture()
  for (let id = 1; id <= 30; id++) {
    await f.open(id)
    f.widget.finish(id, 'silent')
    assert.equal(f.messages.at(-1).reason, 'silent')
    f.paint()
    f.paint()
    assert.equal(f.panel().isVisible(), true)
    const dismiss = [...f.timers].at(-1)
    dismiss()
    assert.equal(f.panel().isVisible(), false)
    assert.equal(f.timers.size, 0)
    assert.equal(f.screen.listenerCount('display-removed'), 1)
  }
  assert.equal(f.windows.length, 1)
  f.widget.dispose()
  assert.equal(f.ipcMain.eventNames().length, 0)
  assert.equal(f.screen.eventNames().length, 0)
})

test('isolated preload exposes only widget controls, paint and a removable state subscription', () => {
  let api
  const ipcRenderer = new EventEmitter()
  const sent = []
  ipcRenderer.send = (...args) => sent.push(args)
  const contextBridge = { exposeInMainWorld(name, value) { assert.equal(name, 'voxtypeWidget'); api = value } }
  runInNewContext(readFileSync(new URL('../desktop/widget-preload.cjs', import.meta.url), 'utf8'),
    { require: () => ({ contextBridge, ipcRenderer }) })
  assert.deepEqual(Object.keys(api).sort(), ['cancel', 'onStateChange', 'painted', 'stop'])
  const values = []
  const remove = api.onStateChange((...args) => values.push(args))
  ipcRenderer.emit('widget:state', { private: true }, { id: 1 })
  remove()
  api.stop(1)
  api.cancel(1)
  assert.deepEqual(values, [[{ id: 1 }]])
  assert.equal(ipcRenderer.listenerCount('widget:state'), 0)
  assert.deepEqual(sent, [['widget:ready'], ['widget:stop', 1], ['widget:cancel', 1]])
})
