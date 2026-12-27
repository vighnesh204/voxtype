const { trustedFrame } = require('../preferences/ipc.cjs')
const { accelerators } = require('../../src/core/shortcuts.js')

const operations = ['getStatus', 'enable', 'disable', 'update', 'stop', 'enterTemporary', 'behavior']

function validArgs(operation, args) {
  if (operation === 'behavior') return args.length === 1 && ['record', 'preview'].includes(args[0])
  if (operation === 'update') {
    return args.length === 1 && typeof args[0] === 'string' &&
      Buffer.byteLength(args[0]) <= 32 && accelerators.includes(args[0])
  }
  if (operation === 'stop') {
    return args.length === 1 && Number.isSafeInteger(args[0]) && args[0] > 0
  }
  return operations.includes(operation) && args.length === 0
}

function sendStatus(contents, entryURL, status) {
  try {
    if (!contents.isDestroyed() && contents.getURL() === entryURL && contents.mainFrame.url === entryURL) {
      contents.send('shortcuts:status', status)
    }
  } catch {
    // A reloading renderer retrieves the latest snapshot when it subscribes.
  }
}

function registerShortcuts(ipcMain, contents, entryURL, preferences, manager) {
  for (const operation of operations) {
    ipcMain.handle('shortcuts:' + operation, async (event, ...args) => {
      try {
        if (!trustedFrame(event, contents, entryURL)) return { ok: false, code: 'denied' }
        if (!validArgs(operation, args)) return { ok: false, code: 'payload' }

        if (operation === 'stop') manager.stop(args[0])
        else if (operation === 'enterTemporary') await preferences.enterTemporary()
        else if (operation !== 'getStatus') {
          const status = await preferences.configureShortcut(operation, args[0])
          return { ok: !status.error, status, code: status.error }
        }
        return { ok: true, status: manager.status() }
      } catch {
        return { ok: false, code: 'unavailable' }
      }
    })
  }
  return () => {
    for (const operation of operations) ipcMain.removeHandler('shortcuts:' + operation)
  }
}

module.exports = { registerShortcuts, sendStatus }
