const { trustedFrame } = require('../preferences/ipc.cjs')
const { PreferenceError } = require('../preferences/schema.cjs')
const { validateOperation } = require('./schema.cjs')

const operations = ['list', 'add', 'update', 'remove', 'setEnabled']
const codes = ['invalid', 'unsupported', 'unsafe', 'changed', 'pending', 'duplicate', 'missing', 'payload', 'full']

function registerDictionary(ipcMain, contents, entryURL, service) {
  for (const op of operations) {
    ipcMain.handle('dictionary:' + op, async (event, ...args) => {
      try {
        if (!trustedFrame(event, contents, entryURL)) return { ok: false, code: 'denied' }
        validateOperation(op, args)
        return { ok: true, entries: await service.run(op, ...args) }
      } catch (error) {
        const code = error instanceof PreferenceError && codes.includes(error.code) ? error.code : 'unavailable'
        return { ok: false, code }
      }
    })
  }
  return () => operations.forEach(op => ipcMain.removeHandler('dictionary:' + op))
}

module.exports = { registerDictionary }
