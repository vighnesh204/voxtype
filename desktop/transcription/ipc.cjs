const { trustedFrame } = require('../preferences/ipc.cjs')
const { speechReadiness } = require('../../src/core/transcription/catalog.js')

function registerSpeechStatus(ipcMain, contents, entryURL, transcription) {
  const channel = 'transcription:getStatus'
  ipcMain.handle(channel, async (event, ...args) => {
    if (!trustedFrame(event, contents, entryURL)) return { ok: false, code: 'denied' }
    if (args.length) return { ok: false, code: 'payload' }
    try {
      const status = await transcription.getStatus()
      if (speechReadiness.includes(status)) return { ok: true, status }
    } catch { /* Return a fixed code without local details. */ }
    return { ok: false, code: 'error' }
  })
  return () => ipcMain.removeHandler(channel)
}

module.exports = { registerSpeechStatus }
