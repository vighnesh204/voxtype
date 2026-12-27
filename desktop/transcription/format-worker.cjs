const { parentPort, workerData } = require('node:worker_threads')
const { formatText } = require('../../src/core/formatting/index.js')

const { text, options, entries } = workerData
const { formattedText, warnings } = formatText(text, options, entries)
parentPort.postMessage({ formattedText, warnings })
