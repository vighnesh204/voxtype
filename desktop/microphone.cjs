const { trustedFrame } = require('./preferences/ipc.cjs')

// Registration and microphone authorization share the main event loop. A
// preview cannot race an outstanding request or a live stream.
function installMicrophone({ ipcMain, session, window, entryURL, previewActive, now = () => performance.now() }) {
  const contents = window.webContents
  let sequence = 0
  let current = null
  const local = origin => origin === 'file://' || origin === 'file:///' || origin === entryURL

  function visible() {
    return !contents.isDestroyed() && window.isVisible() && !window.isMinimized() &&
      contents.mainFrame.url === entryURL && contents.getURL() === entryURL
  }

  function allowed(sender, permission, details) {
    return Boolean(current && current.expires > now() && sender === contents &&
      permission === 'media' && visible() && current.frame === contents.mainFrame &&
      details?.isMainFrame === true && details.requestingUrl === entryURL &&
      details.embeddingOrigin === undefined &&
      (details.securityOrigin === undefined || local(details.securityOrigin)))
  }

  session.setPermissionCheckHandler((sender, permission, origin, details) =>
    allowed(sender, permission, details) && local(origin) && details.mediaType === 'audio' &&
    details.mediaTypes === undefined)

  session.setPermissionRequestHandler((sender, permission, respond, details) => {
    const ok = allowed(sender, permission, details) && !current.requested &&
      Array.isArray(details.mediaTypes) && details.mediaTypes.length === 1 &&
      details.mediaTypes[0] === 'audio' && details.mediaType === undefined
    if (ok) current.requested = true
    respond(ok)
  })

  function interrupt() {
    if (!current) return
    current.expires = 0
    current.interrupted = true
    if (!contents.isDestroyed() && contents.getURL() === entryURL && contents.mainFrame === current.frame) {
      contents.send('microphone:interrupt', current.id)
    }
  }

  function reset() { current = null }

  ipcMain.handle('microphone:begin', (event, ...args) => {
    if (args.length || !trustedFrame(event, contents, entryURL) || !visible() ||
        !window.isFocused() || current || previewActive()) return null
    current = { id: ++sequence, frame: contents.mainFrame, expires: now() + 10000 }
    return current.id
  })
  ipcMain.handle('microphone:acquired', (event, ...args) => {
    if (args.length !== 1 || !current || current.id !== args[0] || current.interrupted ||
        current.expires <= now() || current.frame !== event.senderFrame ||
        !trustedFrame(event, contents, entryURL) || !visible()) return false
    // Closing the permission window leaves only the preview exclusion in place.
    current.expires = 0
    return true
  })
  ipcMain.handle('microphone:end', (event, ...args) => {
    if (args.length === 1 && current && args[0] === current.id && trustedFrame(event, contents, entryURL)) reset()
  })

  for (const event of ['minimize', 'hide', 'close']) window.on(event, interrupt)
  contents.on('did-start-loading', reset)
  contents.on('render-process-gone', reset)
  contents.once('destroyed', reset)
  return { busy: () => current !== null }
}

module.exports = { installMicrophone }
