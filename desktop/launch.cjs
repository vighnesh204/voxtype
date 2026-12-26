const { spawnSync } = require('node:child_process')
const electron = require('electron')

// Editor terminals can inherit Node-only mode. Clear it only for this child.
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const { error, status } = spawnSync(electron, ['.'], { env, stdio: 'inherit' })
if (error) throw error
process.exitCode = status ?? 1
