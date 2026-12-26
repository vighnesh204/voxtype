import manifest from '../../package.json' with { type: 'json' }
import { features, dictationStatus } from './features.js'

export const appMetadata = Object.freeze({
  name: manifest.productName,
  description: manifest.description,
  version: manifest.version,
  channel: 'Development Alpha',
  platform: 'Windows',
  processing: 'Speech recognition and rewriting are planned to run locally on your device.',
  features,
  dictationStatus,
})
