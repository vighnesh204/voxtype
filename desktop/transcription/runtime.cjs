const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')

const root = path.resolve(__dirname, '../../.voxtype-runtime/whisper')
const resources = Object.freeze({ bin: path.join(root, 'bin'), models: path.join(root, 'models') })
const tiny = Object.freeze({
  name: 'ggml-tiny-q5_1.bin', bytes: 32152673,
  sha256: '818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7',
})

// No disk manifest, environment switch or renderer argument can grant execution.
// Populate only after separate download, PE/dependency review and execution approval.
const approvedInventory = null

async function regular(target, directory) {
  const info = await fs.lstat(target)
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1) ||
      path.relative(target, await fs.realpath(target))) throw Error('unsafe')
  return info
}

async function verifyFile(file, expected) {
  const before = await regular(file, false)
  if (before.size !== expected.bytes) return false
  const handle = await fs.open(file, 'r')
  try {
    const opened = await handle.stat()
    if (opened.dev !== before.dev || opened.ino !== before.ino || opened.nlink !== 1) return false
    const hash = createHash('sha256')
    const buffer = Buffer.alloc(65536)
    let total = 0
    while (total < expected.bytes) {
      const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, expected.bytes - total))
      if (!bytesRead) return false
      hash.update(buffer.subarray(0, bytesRead))
      total += bytesRead
    }
    const after = await regular(file, false)
    return after.ino === before.ino && after.dev === before.dev && after.size === total &&
      after.mtimeMs === before.mtimeMs && hash.digest('hex') === expected.sha256
  } finally {
    await handle.close()
  }
}

async function verifyDirectory(dir, inventory) {
  await regular(dir, true)
  const names = await fs.readdir(dir)
  if (!inventory.length || names.length !== inventory.length ||
      new Set(inventory.map(item => item.name.toLowerCase())).size !== inventory.length) return false
  for (const item of inventory) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(item.name) || !names.includes(item.name) ||
        !Number.isSafeInteger(item.bytes) || item.bytes < 1 || !/^[a-f0-9]{64}$/.test(item.sha256) ||
        !await verifyFile(path.join(dir, item.name), item)) return false
  }
  return true
}

async function inspectRuntime() {
  if (!approvedInventory) return { engineInstalled: false }
  const report = { engine: 'whisper.cpp', modelId: 'whisper-tiny', format: 'GGML (.bin)',
    multilingual: true, compatible: process.platform === 'win32' && process.arch === 'x64' }
  try {
    await regular(path.dirname(root), true)
    await regular(root, true)
    await regular(path.join(resources.bin, 'whisper-cli.exe'), false)
    report.engineInstalled = true
    await regular(path.join(resources.models, tiny.name), false)
    report.modelInstalled = true
    report.engineVerified = approvedInventory.some(item => item.name === 'whisper-cli.exe') &&
      await verifyDirectory(resources.bin, approvedInventory)
    report.modelVerified = await verifyDirectory(resources.models, [tiny])
  } catch (error) {
    if (error.code !== 'ENOENT') return { error: true }
  }
  return report
}

module.exports = { resources, tiny, inspectRuntime, verifyDirectory, approvedInventory }
