const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { app, BrowserWindow, globalShortcut, ipcMain, nativeTheme, session, powerMonitor, screen, systemPreferences } = require('electron')
const { createWidget } = require('./widget/manager.cjs')
const { createTranscription } = require('./transcription/coordinator.cjs')
const { createDictation, modelId } = require('./transcription/dictation.cjs')
const { registerSpeechStatus } = require('./transcription/ipc.cjs')
const { createShortcutManager } = require('./shortcuts/manager.cjs')
const { installMicrophone } = require('./microphone.cjs')
const { registerShortcuts, sendStatus } = require('./shortcuts/ipc.cjs')
const { parsePreferences } = require('./preferences/schema.cjs')
const { desktopConfig } = require('./config.cjs')
const { createJsonStorage } = require('./preferences/storage.cjs')
const { createPreferencesService } = require('./preferences/service.cjs')
const { registerPreferences } = require('./preferences/ipc.cjs')
const { createDictionary } = require('./dictionary/service.cjs')
const { registerDictionary } = require('./dictionary/ipc.cjs')

const entry = path.join(__dirname, '..', 'dist', 'index.html')
const entryURL = pathToFileURL(entry).href
const assetsURL = new URL('./assets/', entryURL).href

function restrictSession(localSession, pageURL = entryURL) {
  localSession.setPermissionCheckHandler(() => false)
  localSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  localSession.on('will-download', event => event.preventDefault())
  localSession.webRequest.onBeforeRequest(({ url, resourceType }, respond) => {
    const page = resourceType === 'mainFrame' && url === pageURL
    const asset = ['script', 'stylesheet'].includes(resourceType) && url.startsWith(assetsURL) &&
      (pageURL === entryURL || /^(?:(?:widget|shared)-[\w-]+\.js|styles-[\w-]+\.css)$/.test(url.slice(assetsURL.length)))
    const worklet = pageURL === entryURL && resourceType === 'other' && url.startsWith(assetsURL) &&
      /^capture\.worklet-[\w-]+\.js$/.test(url.slice(assetsURL.length))
    respond({ cancel: !page && !asset && !worklet })
  })
}

async function openWindow() {
  const config = desktopConfig(app.isPackaged)
  if (config.storage !== 'project') {
    console.error('Packaged preference storage is not configured for this development build.')
    app.exit(1)
    return
  }
  const storage = createJsonStorage()
  restrictSession(session.defaultSession)
  // Set the native frame and initial canvas before the renderer can paint.
  const initial = await storage.read().then(parsePreferences).catch(() => null)
  nativeTheme.themeSource = initial?.appearance.theme ?? 'system'
  const window = new BrowserWindow({
    ...config.window,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#212121' : '#ffffff',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
    },
  })

  window.removeMenu()
  const contents = window.webContents
  const dictionary = createDictionary()
  const removeDictionary = registerDictionary(ipcMain, contents, entryURL, dictionary)
  function progress(id, phase) {
    if (!contents.isDestroyed() && contents.getURL() === entryURL) contents.send('microphone:progress', id, phase)
  }
  const transcription = createTranscription({ modelId, progress })
  const removeSpeechStatus = registerSpeechStatus(ipcMain, contents, entryURL, transcription)
  app.once('before-quit', transcription.dispose)
  const widgetSession = session.fromPartition('voxtype-widget')
  restrictSession(widgetSession, new URL('widget.html', entryURL).href)
  const widget = createWidget({
    BrowserWindow, screen, ipcMain, session: widgetSession,
    action: (id, command) => microphone.control(id, command),
    failed: id => microphone.control(id, 'cancel'),
  })
  const microphone = installMicrophone({
    ipcMain, session: session.defaultSession, window, entryURL, widget,
    dictation: createDictation({
      transcription, progress, snapshot: () => preferences.snapshot(),
      vocabulary: () => createDictionary().run('list'),
    }),
    permissionGranted: () => systemPreferences.getMediaAccessStatus('microphone') === 'granted',
    notify: () => shortcuts.publish(),
    previewActive: () => Boolean(shortcuts.status().previewId),
  })
  const shortcuts = createShortcutManager({
    adapter: globalShortcut, recording: microphone,
    canPreview: () => !microphone.busy(),
    isReady: () => app.isReady(),
    notify: status => sendStatus(contents, entryURL, status),
  })
  const preferences = createPreferencesService(storage, shortcuts)
  const removeShortcuts = registerShortcuts(ipcMain, contents, entryURL, preferences, shortcuts)
  powerMonitor.on('suspend', microphone.suspend)
  powerMonitor.on('lock-screen', microphone.suspend)
  app.once('before-quit', microphone.suspend)
  window.once('closed', () => {
    app.removeListener('before-quit', transcription.dispose)
    removeSpeechStatus()
    removeDictionary()
    transcription.dispose()
    powerMonitor.removeListener('suspend', microphone.suspend)
    powerMonitor.removeListener('lock-screen', microphone.suspend)
    app.removeListener('before-quit', microphone.suspend)
    microphone.dispose()
    shortcuts.shutdown()
    widget.dispose()
  })
  app.once('window-all-closed', async () => {
    removeShortcuts()
    shortcuts.shutdown()
    await Promise.all([preferences.drained(), dictionary.drained()])
    app.quit()
  })
  registerPreferences(ipcMain, contents, entryURL, preferences)
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', event => event.preventDefault())
  contents.on('will-frame-navigate', event => event.preventDefault())
  contents.on('will-redirect', event => event.preventDefault())

  // Mirror only the local page's two explicit palettes. Removing the theme
  // color restores the system preference without changing Windows settings.
  contents.on('did-change-theme-color', (_event, color) => {
    if (contents.getURL() !== entryURL) return
    if (color === '#212121') nativeTheme.themeSource = 'dark'
    else if (color?.toLowerCase() === '#ffffff') nativeTheme.themeSource = 'light'
    else if (color === null) nativeTheme.themeSource = 'system'
  })

  await window.loadFile(entry)
  window.show()
}

app.whenReady().then(openWindow).catch(() => {
  console.error('Could not open VoxType. Run npm run build and try again.')
  app.exit(1)
})

