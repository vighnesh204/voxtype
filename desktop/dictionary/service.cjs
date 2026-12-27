const { randomUUID } = require('node:crypto')
const { createDictionaryStorage } = require('../preferences/storage.cjs')
const { PreferenceError: StorageError } = require('../preferences/schema.cjs')
const { maxEntries } = require('../../src/core/vocabulary.js')
const { validateDictionary, validateOperation } = require('./schema.cjs')

function createDictionary(storage = createDictionaryStorage()) {
  let source
  let entries
  let queue = Promise.resolve()

  async function transact(op, args) {
    if (op === 'list') {
      entries = undefined
      source = await storage.read()
      try {
        entries = source === null ? [] : validateDictionary(JSON.parse(source)).entries
      } catch (error) {
        throw new StorageError(error.code === 'unsupported' ? 'unsupported' : 'invalid')
      }
      return structuredClone(entries)
    }
    if (!entries) throw new StorageError('unavailable')
    const next = entries.slice()
    const now = new Date().toISOString()
    if (op === 'add') {
      if (next.length >= maxEntries) throw new StorageError('full')
      const [fields] = args
      next.push({ ...fields, id: randomUUID(), createdAt: now, updatedAt: now })
    } else {
      const [id, value] = args
      const index = next.findIndex(item => item.id === id)
      if (index < 0) throw new StorageError('missing')
      if (op === 'remove') next.splice(index, 1)
      else {
        const patch = op === 'setEnabled' ? { enabled: value } : value
        next[index] = { ...next[index], ...patch, updatedAt: now }
      }
    }
    const data = validateDictionary({ schemaVersion: 1, entries: next })
    source = await storage.save(data, source)
    entries = next
    return structuredClone(entries)
  }

  async function run(op, ...args) {
    validateOperation(op, args)
    const snapshot = structuredClone(args)
    const task = queue.then(() => transact(op, snapshot))
    queue = task.then(() => {}, () => {})
    return task
  }
  return { run, drained: () => queue }
}

module.exports = { createDictionary }
