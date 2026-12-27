const fs = require('node:fs/promises')
const path = require('node:path')
const { PreferenceError, validatePreferences } = require('./schema.cjs')

const project = path.resolve(__dirname, '../..')

async function inspect(target, directory) {
  let info
  try {
    info = await fs.lstat(target)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  const regular = directory ? info.isDirectory() : info.isFile() && info.nlink === 1
  if (!regular || info.isSymbolicLink() || path.relative(target, await fs.realpath(target)) !== '') {
    throw new PreferenceError('unsafe')
  }
  return info
}

// Tests may select a fresh, direct project child. No paths come from IPC.
function createJsonStorage(fixture) {
  return atomicStorage(fixture, 'preferences', 8192, validatePreferences)
}

function createDictionaryStorage(fixture) {
  const { validateDictionary } = require('../dictionary/schema.cjs')
  return atomicStorage(fixture, 'dictionary', 4 * 1024 * 1024, validateDictionary)
}

function atomicStorage(fixture, name, maxBytes, validate) {
  if (fixture !== undefined && (typeof fixture !== 'string' || !/^\.voxtype-test-[a-zA-Z0-9]+$/.test(fixture))) {
    throw new PreferenceError('unsafe')
  }
  const directory = path.join(project, fixture ?? '.voxtype-data')
  const file = path.join(directory, name + '.json')
  const temp = path.join(directory, name + '.pending')

  async function read() {
    if (!await inspect(directory, true)) return null
    const info = await inspect(file, false)
    if (!info) return null
    if (info.size > maxBytes) throw new PreferenceError('invalid')
    const handle = await fs.open(file, 'r')
    try {
      const opened = await handle.stat()
      if (info.dev !== opened.dev || info.ino !== opened.ino || opened.nlink !== 1) {
        throw new PreferenceError('unsafe')
      }
      const bytes = Buffer.alloc(info.size + 1)
      let length = 0
      while (length < bytes.length) {
        const { bytesRead } = await handle.read(bytes, length, bytes.length - length)
        if (!bytesRead) break
        length += bytesRead
      }
      if (length !== info.size) throw new PreferenceError('changed')
      try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, length))
      } catch { throw new PreferenceError('invalid') }
    } finally {
      await handle.close()
    }
  }

  async function save(value, expected) {
    const text = JSON.stringify(validate(value), null, 2) + '\n'
    if (Buffer.byteLength(text) > maxBytes) throw new PreferenceError('invalid')
    if (!await inspect(directory, true)) {
      try {
        await fs.mkdir(directory, { mode: 0o700 })
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
    }
    if (!await inspect(directory, true)) throw new PreferenceError('unsafe')
    // Exclusive creation also serializes replacements across app processes.
    // A previous interrupted write is never re-used or silently discarded.
    let handle
    try {
      handle = await fs.open(temp, 'wx', 0o600)
    } catch (error) {
      if (error.code === 'EEXIST') throw new PreferenceError('pending')
      throw error
    }
    let created
    async function ownsPendingFile() {
      if (!created || !await inspect(directory, true)) return false
      const info = await inspect(temp, false)
      return info && info.ino === created.ino && info.dev === created.dev
    }
    try {
      try {
        created = await handle.stat()
        await handle.writeFile(text, 'utf8')
        await handle.sync()
      } finally {
        await handle.close()
      }
      // Preserve external edits and refuse to replace unexpected files or links.
      if (await read() !== expected) throw new PreferenceError('changed')
      if (!await ownsPendingFile()) throw new PreferenceError('unsafe')
      await fs.rename(temp, file)
      return text
    } catch (error) {
      try {
        if (await ownsPendingFile()) await fs.unlink(temp)
      } catch {
        // An orphaned temp file is safer than following a changed directory.
      }
      throw error
    }
  }

  return { read, save }
}

module.exports = { createJsonStorage, createDictionaryStorage }
