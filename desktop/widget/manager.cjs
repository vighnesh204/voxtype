const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { trustedFrame } = require('../preferences/ipc.cjs')
const { widgetBounds, activationDisplay } = require('./positioning.cjs')

const entry = path.resolve(__dirname, '../../dist/widget.html')
const entryURL = pathToFileURL(entry).href
const displayEvents = ['display-added', 'display-removed', 'display-metrics-changed']

function createWidget({ BrowserWindow, screen, ipcMain, session, action, failed, clock = globalThis }) {
  let panel
  let ready = false
  let current
  let revision = 0
  let disposed = false
  const now = () => clock.performance.now()

  function visible(id) {
    return Boolean(current && current.id === id && current.shown && panel && !panel.isDestroyed() &&
      panel.isVisible() && !panel.isMinimized() && panel.isAlwaysOnTop() &&
      !panel.webContents.isDestroyed() && panel.webContents.getURL() === entryURL)
  }

  function drop() {
    const old = panel
    panel = null
    ready = false
    if (old && !old.isDestroyed()) old.destroy()
  }

  function hide() {
    const previous = current
    if (!previous) return
    current = null
    clock.clearInterval(previous.monitor)
    clock.clearTimeout(previous.dismiss)
    previous.resolve(false)
    if (!previous.shown || previous.pending) drop()
    else if (panel && !panel.isDestroyed()) panel.hide()
  }

  function failure() {
    const id = current?.id
    drop()
    hide()
    if (id) failed(id)
  }

  function reposition() {
    if (!current) return
    try {
      const display = screen.getAllDisplays().find(item => item.id === current.display) ?? screen.getPrimaryDisplay()
      current.display = display.id
      panel.setBounds(widgetBounds(display))
    } catch { failure() }
  }

  function create(bounds) {
    const win = new BrowserWindow({
      ...bounds, show: false, frame: false, transparent: true, backgroundColor: '#00000000',
      alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: false,
      minimizable: false, maximizable: false, fullscreenable: false, hasShadow: false,
      webPreferences: {
        session, preload: path.resolve(__dirname, '../widget-preload.cjs'),
        sandbox: true, contextIsolation: true, nodeIntegration: false,
        webSecurity: true, webviewTag: false, devTools: false, spellcheck: false,
      },
    })
    panel = win
    win.removeMenu()
    const contents = win.webContents
    const broken = () => { if (panel === win) failure() }
    for (const name of ['closed', 'unresponsive', 'minimize']) win.on(name, broken)
    win.on('hide', () => { if (current && !win.isVisible()) broken() })
    for (const name of ['render-process-gone', 'preload-error', 'did-fail-load', 'destroyed']) contents.on(name, broken)
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    for (const name of ['will-navigate', 'will-frame-navigate', 'will-redirect']) {
      contents.on(name, event => event.preventDefault())
    }
    contents.on('did-start-loading', () => { if (ready) broken() })
    win.loadFile(entry).catch(broken)
  }

  // One outstanding render at a time. New level samples replace the pending
  // snapshot instead of building up a queue on a slow renderer.
  function send() {
    if (!current || !ready || current.pending) return
    if (current.shown && !visible(current.id)) return failure()
    current.pending = ++revision
    current.sent = now()
    try {
      const { id, phase, seconds, level, reason } = current
      panel.webContents.send('widget:state', { id, phase, seconds, level, reason, revision })
    } catch { failure() }
  }

  function watch() {
    if (!current) return
    if (!current.shown) {
      if (now() - current.created > 4000) failure()
    } else if (!visible(current.id) || (current.pending && now() - current.sent > 1500)) {
      failure()
    } else if (now() - current.sent > 500) send()
  }

  function open(id, phase = 'requesting') {
    if (disposed || !Number.isSafeInteger(id) || id < 1) return Promise.resolve(false)
    if (current?.id === id) return current.opened
    if (current && !current.dismiss) return Promise.resolve(false)
    hide()
    const { promise, resolve } = Promise.withResolvers()
    current = { id, phase, seconds: 0, level: 0, reason: null, opened: promise, resolve, created: now() }
    try {
      const display = activationDisplay(screen)
      const bounds = widgetBounds(display)
      current.display = display.id
      current.monitor = clock.setInterval(watch, 250)
      if (panel) {
        panel.setBounds(bounds)
        send()
      } else create(bounds)
    } catch { failure() }
    return promise
  }

  function update(id, phase, reason = null) {
    if (current?.id !== id || current.dismiss) return
    current.phase = phase
    current.reason = reason
    current.level = 0
    current.dirty = Boolean(current.pending)
    send()
  }

  function level(id, value, seconds) {
    if (!visible(id) || current.phase !== 'capturing' || current.dismiss ||
        !Number.isFinite(value) || value < 0 || value > 1 ||
        !Number.isFinite(seconds) || seconds < current.seconds || seconds > 90 ||
        now() - (current.lastLevel ?? -Infinity) < 50) return false
    current.lastLevel = now()
    current.seconds = seconds
    current.level = value
    send()
    return true
  }

  function finish(id, reason) {
    if (current?.id !== id || current.dismiss) return
    if (!current.shown || reason === 'cancelled') return hide()
    update(id, 'result', reason)
    if (current) current.dismiss = clock.setTimeout(() => {
      if (current?.id === id) hide()
    }, 2000)
  }

  function painted(id, seq) {
    if (id !== current.id || seq !== current.pending || !Number.isSafeInteger(seq)) return
    current.pending = null
    if (!current.shown) {
      try {
        panel.showInactive()
        if (!current) return
        current.shown = true
        if (!visible(id)) return failure()
        current.resolve(true)
      } catch { return failure() }
    }
    if (current.dirty) {
      current.dirty = false
      send()
    }
  }

  const listeners = []
  function listen(name, count, fn) {
    const handle = (event, ...args) => {
      if (!current || !panel || args.length !== count ||
          !trustedFrame(event, panel.webContents, entryURL)) return
      fn(...args)
    }
    ipcMain.on(name, handle)
    listeners.push(() => ipcMain.removeListener(name, handle))
  }

  listen('widget:ready', 0, () => {
    if (ready) return
    ready = true
    send()
  })
  listen('widget:painted', 2, painted)
  for (const command of ['stop', 'cancel']) {
    listen('widget:' + command, 1, id => {
      if (!visible(id) || current.dismiss || !['capturing', 'requesting', 'opening', 'finalizing'].includes(current.phase)) return
      if (command === 'stop' && current.phase !== 'capturing') return
      action(id, command)
    })
  }

  for (const event of displayEvents) screen.on(event, reposition)
  function dispose() {
    disposed = true
    for (const remove of listeners.splice(0)) remove()
    for (const event of displayEvents) screen.removeListener(event, reposition)
    hide()
    drop()
  }

  return { open, update, level, finish, visible, dispose }
}

module.exports = { createWidget }
