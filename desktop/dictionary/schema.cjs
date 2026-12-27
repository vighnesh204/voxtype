const { categories, fieldError, normalize, maxEntries } = require('../../src/core/vocabulary.js')
const { PreferenceError: StorageError } = require('../preferences/schema.cjs')

function exact(value, keys) {
  return value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

const fields = ['phrase', 'replacement', 'category', 'enabled']
const validId = id => typeof id === 'string' && id.length === 36 &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
const timestamp = value => typeof value === 'string' && value.length === 24 &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

function validFields(value) {
  return !fieldError(value) && categories.includes(value.category) && typeof value.enabled === 'boolean'
}

function validateOperation(op, args) {
  const [id, value] = args
  const draft = op === 'add' ? id : value
  const ok = (op === 'list' && !args.length) ||
    (op === 'remove' && args.length === 1 && validId(id)) ||
    (op === 'setEnabled' && args.length === 2 && validId(id) && typeof value === 'boolean') ||
    (((op === 'add' && args.length === 1) || (op === 'update' && args.length === 2 && validId(id))) &&
      exact(draft, fields) && validFields(draft))
  if (!ok || Buffer.byteLength(JSON.stringify(args)) > 4096) throw new StorageError('payload')
}

function validateDictionary(data) {
  if (Number.isInteger(data?.schemaVersion) && data.schemaVersion > 1) throw new StorageError('unsupported')
  if (!exact(data, ['schemaVersion', 'entries']) || data.schemaVersion !== 1 ||
      !Array.isArray(data.entries) || data.entries.length > maxEntries) throw new StorageError('invalid')
  const ids = new Set()
  const keys = new Set()
  for (const item of data.entries) {
    if (!exact(item, [...fields, 'id', 'createdAt', 'updatedAt']) || !validFields(item) ||
        !validId(item.id) || ids.has(item.id) || !timestamp(item.createdAt) ||
        !timestamp(item.updatedAt) || item.updatedAt < item.createdAt) throw new StorageError('invalid')
    const key = normalize(item.phrase)
    if (keys.has(key)) throw new StorageError('duplicate')
    keys.add(key)
    ids.add(item.id)
  }
  return data
}

module.exports = { validateOperation, validateDictionary }
