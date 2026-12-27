const { trustedFrame } = require('./preferences/ipc.cjs')
const { maxSamples } = require('../src/core/audio/analysis.js')

const results = new Set(['ok', 'silent', 'short', 'empty', 'invalid', 'denied', 'missing',
  'unavailable', 'disconnected', 'constraints', 'changed', 'timeout', 'processing',
  'unsupported', 'busy', 'pending', 'cancelled'])

// Main owns authorization and session identity. Only the dashboard owns a stream.
function installMicrophone({ ipcMain, session, window, entryURL, previewActive, widget, dictation,
  permissionGranted = () => false, notify = () => {}, clock = globalThis }) {
  const contents = window.webContents
  let sequence = 0
  let current = null
  let tested = false
  let armed = false
  let lastPress = -Infinity
  const now = () => clock.performance.now()
  const local = origin => origin === 'file://' || origin === 'file:///' || origin === entryURL

  function documentReady() {
    return !contents.isDestroyed() && contents.mainFrame.url === entryURL && contents.getURL() === entryURL
  }

  function permitted() {
    try { return permissionGranted() === true } catch { return false }
  }

  function visible() {
    if (!current || current.interrupted || !documentReady() || !widget.visible(current.id)) return false
    if (current.shortcut) return armed && tested && (window.isVisible() || window.isMinimized())
    return window.isVisible() && !window.isMinimized()
  }

  function allowed(sender, permission, details) {
    return Boolean(current && current.expires > now() && sender === contents &&
      permission === 'media' && visible() && current.frame === contents.mainFrame &&
      (!current.shortcut || permitted()) && details?.isMainFrame === true &&
      details.requestingUrl === entryURL && details.embeddingOrigin === undefined &&
      (details.securityOrigin === undefined || local(details.securityOrigin)))
  }

  session.setPermissionCheckHandler((sender, permission, origin, details) => {
    const ok = allowed(sender, permission, details) && local(origin) && details.mediaType === 'audio' &&
      details.mediaTypes === undefined
    if (ok) current.checked = true
    return ok
  })

  session.setPermissionRequestHandler((sender, permission, respond, details) => {
    const ok = allowed(sender, permission, details) && !current.requested &&
      Array.isArray(details.mediaTypes) && details.mediaTypes.length === 1 &&
      details.mediaTypes[0] === 'audio' && details.mediaType === undefined
    if (ok) current.requested = true
    respond(ok)
  })

  function reset(reason = 'cancelled') {
    if (!current) return
    const run = current
    current = null
    run.controller?.abort()
    clock.clearTimeout(run.deadline)
    clock.clearTimeout(run.abort)
    if (run.shortcut && !contents.isDestroyed()) contents.setBackgroundThrottling(true)
    widget.finish(run.id, reason)
  }

  function interrupt() {
    const run = current
    if (!run || run.interrupted) return
    run.interrupted = true
    run.expires = 0
    if (run.phase === 'processing' || run.phase === 'preflight') return reset()
    // Keep a healthy indicator visible until the owner confirms track release.
    if (!run.dispatched || !documentReady()) return reset()
    // A wedged capture owner cannot be trusted to release tracks. Closing its
    // document is the last resort if even cancellation is not acknowledged.
    run.abort = clock.setTimeout(() => {
      if (current === run && !contents.isDestroyed()) window.destroy()
    }, 2000)
    try { contents.send('microphone:interrupt', run.id) } catch {
      if (!contents.isDestroyed()) window.destroy()
    }
  }

  function control(id, command) {
    if (!current || current.id !== id || current.interrupted) return
    if (command === 'cancel') return interrupt()
    if (command !== 'stop' || current.phase !== 'capturing' || current.stopping) return
    current.stopping = true
    clock.clearTimeout(current.deadline)
    current.deadline = clock.setTimeout(interrupt, 1800)
    try { contents.send('microphone:stop', id) } catch { interrupt() }
  }

  async function begin(shortcut, dictate = false) {
    if (current || previewActive() || !documentReady()) return null
    const run = { id: ++sequence, frame: contents.mainFrame, shortcut, phase: 'requesting', expires: 0 }
    current = run
    if (dictate) {
      run.phase = 'preflight'
      run.deadline = clock.setTimeout(interrupt, 9000)
      try { run.settings = await dictation.prepare() } catch { /* Fail closed. */ }
      if (current !== run) return null
      clock.clearTimeout(run.deadline)
      if (!run.settings || !documentReady() || !window.isFocused() || !window.isVisible() || window.isMinimized()) {
        reset()
        return null
      }
      run.phase = 'requesting'
    }
    const shown = await widget.open(run.id)
    if (current !== run) return null
    if (!shown || !visible() || (shortcut && !permitted())) {
      reset('denied')
      return null
    }
    run.dispatched = true
    run.expires = now() + 10000
    run.deadline = clock.setTimeout(interrupt, 11000)
    if (shortcut) {
      try {
        contents.setBackgroundThrottling(false)
        contents.send('microphone:shortcut', run.id)
      } catch {
        interrupt()
        return null
      }
    }
    return run.id
  }

  function authorization() {
    return { tested, armed, permitted: tested && permitted() }
  }

  function canArm() {
    return !current && !previewActive() && tested && permitted() && documentReady() &&
      window.isFocused() && window.isVisible() && !window.isMinimized()
  }

  function disarm() {
    if (current?.shortcut) interrupt()
    armed = false
  }

  async function toggle() {
    const time = now()
    const gap = time - lastPress
    lastPress = time
    if (gap < 600) return
    if (current) {
      if (current.shortcut && current.phase !== 'finalizing') {
        control(current.id, current.phase === 'capturing' ? 'stop' : 'cancel')
      }
      return
    }
    if (!armed || !tested || !permitted()) {
      armed = false
      notify()
      const id = ++sequence
      if (await widget.open(id, 'setup')) widget.finish(id, 'setup')
      return
    }
    await begin(true)
  }

  const handles = []
  function handle(name, fn) {
    const channel = 'microphone:' + name
    handles.push(channel)
    ipcMain.handle(channel, (event, ...args) => {
      if (!trustedFrame(event, contents, entryURL)) return name === 'begin' ? null : false
      return fn(...args)
    })
  }

  handle('begin', (...args) => {
    if (args.length || !window.isVisible() || window.isMinimized() || !window.isFocused()) return null
    return begin(false)
  })
  handle('beginDictation', (...args) => {
    if (!dictation || args.length || !window.isVisible() || window.isMinimized() || !window.isFocused()) return null
    return begin(false, true)
  })
  handle('submit', async (...args) => {
    const [id, pcm] = args
    const run = current
    try {
      if (args.length !== 2 || !run?.settings || run.id !== id || run.phase !== 'finalizing' ||
          run.interrupted || !visible() || run.frame !== contents.mainFrame ||
          !(pcm instanceof Float32Array) || !pcm.length || pcm.length > maxSamples ||
          pcm.buffer.byteLength !== pcm.byteLength) return false
      run.phase = 'processing'
      run.controller = new AbortController()
      clock.clearTimeout(run.deadline)
      widget.finish(id, 'cancelled')
      try {
        const answer = await dictation.submit(id, pcm, run.settings, run.controller.signal)
        if (current !== run || !documentReady() || run.frame !== contents.mainFrame) return { phase: 'cancelled' }
        return answer
      } catch {
        return { phase: 'error', code: 'processing-failed' }
      } finally {
        if (current === run) reset()
      }
    } finally {
      if (pcm instanceof Float32Array && !pcm.buffer.detached && pcm.length <= maxSamples) pcm.fill(0)
    }
  })
  handle('acquired', (...args) => {
    if (args.length !== 1 || !current || current.id !== args[0] || current.expires <= now() ||
        (!current.checked && !current.requested) || current.frame !== contents.mainFrame ||
        !visible() || (current.shortcut && !permitted())) return false
    current.expires = 0
    current.phase = 'opening'
    clock.clearTimeout(current.deadline)
    current.deadline = clock.setTimeout(() => {
      if (current?.id !== args[0]) return
      if (current.phase === 'capturing') control(args[0], 'stop')
      else interrupt()
    }, 90000)
    widget.update(current.id, 'opening')
    return true
  })
  handle('phase', (...args) => {
    const [id, phase] = args
    if (args.length !== 2 || current?.id !== id || !visible()) return false
    if (phase !== (current.phase === 'opening' ? 'capturing' : 'finalizing') ||
        !['opening', 'capturing'].includes(current.phase)) return false
    current.phase = phase
    if (phase === 'finalizing') {
      clock.clearTimeout(current.deadline)
      current.deadline = clock.setTimeout(interrupt, 1800)
    }
    widget.update(id, phase)
    return true
  })
  handle('level', (...args) => {
    const [id, value, seconds] = args
    return args.length === 3 && current?.id === id && current?.phase === 'capturing' &&
      visible() && widget.level(id, value, seconds)
  })
  handle('end', (...args) => {
    const [id, reason = 'cancelled'] = args
    if (!current || current.id !== id || args.length > 2 || !results.has(reason)) return false
    const success = reason === 'ok' && current.phase === 'finalizing' && !current.interrupted
    if (!current.shortcut && !current.settings && success) tested = true
    if (!['ok', 'cancelled', 'short', 'empty', 'silent'].includes(reason)) tested = armed = false
    reset(current.interrupted ? 'cancelled' : reason === 'ok' && !success ? 'processing' : reason)
    notify()
    return true
  })

  function invalidate() {
    tested = armed = false
    reset()
  }
  function suspend() {
    tested = armed = false
    interrupt()
    notify()
  }
  function dashboardHidden() {
    if (!current?.shortcut || !window.isMinimized() || !visible()) interrupt()
  }
  window.on('minimize', dashboardHidden)
  window.on('hide', dashboardHidden)
  window.on('close', interrupt)
  contents.on('did-start-loading', invalidate)
  contents.on('render-process-gone', invalidate)
  contents.once('destroyed', invalidate)

  function dispose() {
    invalidate()
    for (const handle of handles) ipcMain.removeHandler(handle)
    window.removeListener('minimize', dashboardHidden)
    window.removeListener('hide', dashboardHidden)
    window.removeListener('close', interrupt)
    contents.removeListener('did-start-loading', invalidate)
    contents.removeListener('render-process-gone', invalidate)
    contents.removeListener('destroyed', invalidate)
  }

  return {
    busy: () => current !== null, authorization, canArm, toggle, control, suspend, dispose, disarm,
    arm() { armed = canArm() },
  }
}

module.exports = { installMicrophone }
