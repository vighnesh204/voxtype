import assert from 'node:assert/strict'
import test from 'node:test'
import manifest from '../package.json' with { type: 'json' }
import { desktopConfig } from '../desktop/config.cjs'
import { appMetadata } from '../src/core/metadata.js'
import { availability, features, dictationStatus, speechModelStatus } from '../src/core/features.js'

test('public metadata matches the manifest and describes a Windows development alpha', () => {
  assert.equal(appMetadata.name, manifest.productName)
  assert.equal(appMetadata.description, manifest.description)
  assert.equal(appMetadata.version, manifest.version)
  assert.equal(appMetadata.channel, 'Development Alpha')
  assert.equal(appMetadata.platform, 'Windows')
  assert.match(appMetadata.processing, /locally/)
  assert.equal(appMetadata.features, features)
  assert.equal(appMetadata.dictationStatus, 'Unavailable')
  assert.equal(speechModelStatus, 'No model installed')
  assert.equal(Object.hasOwn(appMetadata, 'scripts'), false)
})

test('availability separates current controls, demonstrations and future integrations', () => {
  for (const id of ['navigation', 'onboarding', 'preferences', 'themes', 'languageSelection', 'writingSelection', 'shortcuts']) {
    assert.equal(availability(features[id]), 'Available', id)
  }
  assert.equal(availability(features.widget), 'Available')
  assert.equal(availability(features.sessionActivation), 'Available')
  for (const id of ['dictionary', 'vocabularyMatching', 'dictionaryPlayground']) {
    assert.equal(availability(features[id]), 'Available')
  }
  for (const id of ['widgetPreview', 'voiceStates', 'writingExamples']) {
    assert.equal(availability(features[id]), 'Preview', id)
  }
  assert.equal(availability(features.microphoneTest), 'Available')
  assert.equal(availability(features.recording), 'Unavailable')
  for (const id of ['transcription', 'insertion', 'rewriting', 'modelManagement', 'history']) {
    assert.equal(availability(features[id]), 'Planned', id)
  }
  assert.equal(dictationStatus, 'Unavailable')
})

test('implementation, installed models and runtime readiness are separate requirements', () => {
  const ready = { implementation: 'implemented', model: 'installed', runtime: 'ready' }
  assert.equal(availability(ready), 'Available')
  assert.equal(availability({ ...ready, implementation: 'planned' }), 'Planned')
  assert.equal(availability({ ...ready, implementation: 'preview' }), 'Preview')
  assert.equal(availability({ ...ready, model: 'missing' }), 'Model required')
  assert.equal(availability({ ...ready, model: 'unknown' }), 'Unavailable')
  assert.equal(availability({ ...ready, runtime: 'unavailable' }), 'Unavailable')
  assert.equal(availability(undefined), 'Unavailable')
})

test('only an explicit development runtime selects project storage', () => {
  assert.equal(desktopConfig(false).storage, 'project')
  assert.equal(desktopConfig(false).window.title, manifest.productName)
  assert.equal(desktopConfig(true).storage, 'deferred')
  assert.equal(desktopConfig(undefined).storage, 'deferred')
  assert.equal(desktopConfig('false').storage, 'deferred')
  assert.deepEqual(desktopConfig(false).window, desktopConfig(true).window)
})
