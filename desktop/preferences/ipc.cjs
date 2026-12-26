const { createDefaults } = require('./defaults.cjs')
const { PreferenceError, validateUpdate } = require('./schema.cjs')

const operations = ['get', 'update', 'step', 'complete', 'restart', 'reset']
const maxPayloadBytes = 256

function validateArguments(operation, args) {
  const count = operation === 'step' || operation === 'update' ? 1 : 0
  if (args.length !== count) throw new PreferenceError('payload')
  if (operation === 'update') validateUpdate(args[0])
  if (operation === 'step' && ![0, 1, 2, 3].includes(args[0])) throw new PreferenceError('payload')
  // Validate the flat shape first so nested or cyclic objects are never serialized.
  if (Buffer.byteLength(JSON.stringify(args)) > maxPayloadBytes) throw new PreferenceError('payload')
}

function trustedFrame(event, contents, entryURL) {
  const frame = event.senderFrame
  return event.sender === contents && !contents.isDestroyed() && frame &&
    frame === contents.mainFrame && frame.url === entryURL && contents.getURL() === entryURL
}

function registerPreferences(ipcMain, contents, entryURL, service) {
  for (const operation of operations) {
    ipcMain.handle('preferences:' + operation, async (event, ...args) => {
      try {
        if (!trustedFrame(event, contents, entryURL)) {
          return { ok: false, code: 'denied' }
        }
        validateArguments(operation, args)
        return { ok: true, preferences: await service[operation](...args) }
      } catch (error) {
        const code = error instanceof PreferenceError ? error.code : 'unavailable'
        if (operation === 'get' && code !== 'payload') {
          return { ok: false, code, defaults: createDefaults() }
        }
        return { ok: false, code }
      }
    })
  }
}

module.exports = { registerPreferences, trustedFrame }
