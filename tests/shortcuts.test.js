import assert from 'node:assert/strict'
import test from 'node:test'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'
import { parsePreferences } from '../desktop/preferences/schema.cjs'
import { createShortcutManager } from '../desktop/shortcuts/manager.cjs'
import { accelerators, defaultShortcut, validShortcut, shortcutLabel } from '../src/core/shortcuts.js'
import { shortcutRegistration } from '../src/core/features.js'

const [first, second, third] = accelerators

function setup(saved = createDefaults()) {
  let data = JSON.stringify(saved)
  let now = 0
  const timers = new Map()
  const callbacks = new Map()
  const events = []
  const snapshots = []
  const storage = {
    read: async () => data,
    async save(next) {
      events.push('save')
      data = JSON.stringify(next)
      return data
    },
  }
  const adapter = {
    ready: true,
    register(key, callback) {
      events.push('register ' + key)
      if (key === adapter.conflict || callbacks.has(key)) return false
      callbacks.set(key, callback)
      return true
    },
    unregister(key) {
      events.push('release ' + key)
      callbacks.delete(key)
    },
  }
  const manager = createShortcutManager({
    adapter, isReady: () => adapter.ready, notify: status => snapshots.push(status),
    clock: {
      now: () => now,
      schedule(callback, delay) {
        timers.set(callback, delay)
        return callback
      },
      clear: timer => timers.delete(timer),
    },
  })
  const service = createPreferencesService(storage, manager)
  return {
    service, manager, adapter, events, snapshots, storage, callbacks, timers,
    status: manager.status, change: service.configureShortcut,
    config: () => JSON.parse(data).shortcuts,
    press(delta = 1000) {
      now += delta
      callbacks.get(manager.status().registered)()
    },
  }
}

test('only three canonical toggle accelerators and strict boolean opt-ins are supported', () => {
  assert.deepEqual(accelerators, ['Control+Shift+Space', 'Control+Alt+Space', 'Control+Shift+F8'])
  assert.equal(shortcutLabel(first), 'Ctrl + Shift + Space')
  for (const activation of accelerators) {
    assert.equal(validShortcut({ ...defaultShortcut, activation }), true)
  }
  for (const activation of ['a', 'Space', 'Escape', 'Alt+Tab', 'Alt+F4', 'Win+L',
    'Control+C', 'Control+V', 'Control+X', 'Control+A', 'Control+Z', 'Control+Shift+Space ',
    'Ctrl+Shift+Space', 'Control+Shift+A', null, {}, [first]]) {
    assert.equal(validShortcut({ ...defaultShortcut, activation }), false)
  }
  for (const patch of [{ mode: 'hold' }, { enabled: 1 }, { enabled: 'false' }, { extra: 1 }]) {
    const shortcuts = { ...defaultShortcut, ...patch }
    assert.throws(() => parsePreferences(JSON.stringify({ ...createDefaults(), shortcuts })), { code: 'invalid' })
  }
})

test('defaults and disabled selection never register or enable, including after reload', async () => {
  const { service, events, change, status, config } = setup()
  await service.get()
  assert.equal(shortcutRegistration(status()), 'Disabled')
  await change('update', second)
  await service.get()
  assert.deepEqual(config(), { ...defaultShortcut, activation: second })
  assert.deepEqual(events, ['save'])
  await assert.rejects(service.update({ section: 'shortcuts', key: 'enabled', value: true }))
  await assert.rejects(change('update', 'Alt+F4'))
  assert.deepEqual(events, ['save'])
})

test('registration only runs after readiness and explicit opt-in, concurrent enables coalesce', async () => {
  const { service, adapter, events, change, status, snapshots } = setup()
  await service.get()
  adapter.ready = false
  await change('enable')
  assert.equal(shortcutRegistration(status()), 'Registration failed')
  assert.deepEqual(events, [])
  adapter.ready = true
  await Promise.all([change('enable'), change('enable'), service.get()])
  assert.deepEqual(events, ['register ' + first, 'save'])
  assert.ok(snapshots.some(item => shortcutRegistration(item) === 'Registering'))
  assert.equal(shortcutRegistration(status()), 'Active')
})

test('conflict and adapter exception leave initial opt-in disabled', async () => {
  const { service, adapter, change, status, config } = setup()
  await service.get()
  adapter.conflict = first
  await change('enable')
  assert.equal(shortcutRegistration(status()), 'Shortcut unavailable')
  adapter.register = () => { throw new Error('private driver detail') }
  await change('enable')
  assert.equal(shortcutRegistration(status()), 'Registration failed')
  assert.equal(status().registered, null)
  assert.deepEqual(config(), defaultShortcut)
  assert.doesNotMatch(JSON.stringify(status()), /private/)
})

test('saved opt-in restores on launch and remains distinct from restart conflict and retry', async () => {
  const saved = { ...createDefaults(), shortcuts: { ...defaultShortcut, enabled: true } }
  const { service, adapter, change, status, events } = setup(saved)
  adapter.conflict = first
  await service.get()
  assert.equal(status().enabled, true)
  assert.equal(status().registered, null)
  assert.equal(status().error, 'conflict')
  adapter.conflict = null
  await change('enable')
  assert.equal(status().registered, first)
  assert.deepEqual(events, ['register ' + first, 'register ' + first])
  const reopened = setup(saved)
  await reopened.service.get()
  assert.equal(reopened.status().registered, first)
})

test('replacement registers, saves, then releases only the previous key and ignores its stale callback', async () => {
  const { service, change, status, events, callbacks, config } = setup()
  await service.get()
  await change('enable')
  const stale = callbacks.get(first)
  await change('update', second)
  assert.deepEqual(events.slice(2), ['register ' + second, 'save', 'release ' + first])
  assert.equal(status().registered, second)
  assert.equal(config().activation, second)
  await change('update', first)
  stale()
  assert.equal(status().previewId, null)
  callbacks.get(first)()
  assert.ok(status().previewId)
})

test('conflicting or throwing replacement keeps the working key, preview and saved selection', async () => {
  const { service, change, adapter, status, press, config, callbacks } = setup()
  await service.get()
  await change('enable')
  press()
  adapter.conflict = second
  await change('update', second)
  assert.equal(status().error, 'conflict')
  adapter.register = () => { throw new Error() }
  await change('update', third)
  assert.equal(status().error, 'failed')
  assert.equal(status().registered, first)
  assert.equal(config().activation, first)
  assert.deepEqual([...callbacks.keys()], [first])
  assert.ok(status().previewId)
  press()
  assert.equal(status().previewId, null)
})

test('failed persistence rolls back both a first opt-in and a replacement', async () => {
  const { service, change, storage, status, callbacks, config } = setup()
  await service.get()
  const save = storage.save
  storage.save = async () => { throw new Error('disk') }
  await change('enable')
  assert.equal(callbacks.size, 0)
  assert.equal(status().enabled, false)
  storage.save = save
  await change('enable')
  storage.save = async () => { throw new Error('disk') }
  await change('update', second)
  assert.equal(status().error, 'storage')
  assert.equal(status().registered, first)
  assert.deepEqual([...callbacks.keys()], [first])
  await change('disable')
  assert.equal(status().registered, first)
  assert.equal(config().enabled, true)
  storage.save = save
  await service.get()
  assert.equal(status().error, null)
  assert.equal(status().registered, first)
  await change('update', second)
  assert.equal(status().registered, second)
  assert.deepEqual([...callbacks.keys()], [second])
})

test('renderer reload recovers the same preview without a duplicate binding', async () => {
  const { service, change, status, events, press } = setup()
  await service.get()
  await change('enable')
  press()
  const before = status()
  await service.get()
  assert.equal(status().previewId, before.previewId)
  assert.ok(status().revision > before.revision)
  assert.deepEqual(events, ['register ' + first, 'save'])
  press()
  assert.equal(status().previewId, null)
})

test('rapid or continuous repeats extend the quiet period and a later press stops the preview', async () => {
  const { service, change, press, status, timers } = setup()
  await service.get()
  await change('enable')
  press()
  const id = status().previewId
  assert.ok(id)
  for (let index = 0; index < 20; index++) press(100)
  assert.equal(status().previewId, id)
  assert.equal(timers.size, 1)
  press()
  assert.equal(status().previewId, null)
  assert.equal(timers.size, 0)
})

test('stop, timeout and stale session callbacks cannot cancel a newer preview', async () => {
  const { service, change, press, status, timers, manager } = setup()
  await service.get()
  await change('enable')
  press()
  const id = status().previewId
  const [[expire, duration]] = timers
  assert.equal(duration, 30000)
  manager.stop(id)
  assert.equal(timers.size, 0)
  press()
  expire()
  manager.stop(id)
  assert.ok(status().previewId > id)
  timers.keys().next().value()
  assert.equal(status().previewId, null)
  assert.equal(timers.size, 0)
})

for (const action of ['disable', 'reset', 'shutdown', 'temporary']) {
  test(action + ' releases the owned key, cancels the preview and invalidates callbacks', async () => {
    const { service, change, press, status, timers, manager, callbacks, config } = setup()
    await service.get()
    await change('update', third)
    await change('enable')
    const stale = callbacks.get(third)
    press()
    if (action === 'disable') await change('disable')
    if (action === 'reset') await service.reset()
    if (action === 'shutdown') manager.shutdown()
    if (action === 'temporary') await service.enterTemporary()
    stale()
    assert.equal(timers.size, 0)
    assert.equal(callbacks.size, 0)
    assert.equal(status().previewId, null)
    assert.equal(status().registered, null)
    if (action === 'reset') assert.deepEqual(config(), defaultShortcut)
    if (action === 'disable') assert.deepEqual(config(), { ...defaultShortcut, activation: third })
    if (action === 'temporary') {
      await assert.rejects(change('enable'), { code: 'unavailable' })
      assert.equal(config().enabled, true)
      await service.get()
      assert.equal(status().registered, third)
    }
  })
}

test('failed preference reload releases the shortcut and blocks changes', async () => {
  const { service, storage, change, callbacks } = setup()
  await service.get()
  await change('enable')
  storage.read = async () => '{'
  await assert.rejects(service.get())
  await assert.rejects(change('enable'))
  assert.equal(callbacks.size, 0)
})

test('quitting during replacement releases pending and active keys without activating the candidate', async () => {
  const { service, storage, change, status, manager, callbacks } = setup()
  await service.get()
  await change('enable')
  const saving = Promise.withResolvers()
  const started = Promise.withResolvers()
  storage.save = () => {
    started.resolve()
    return saving.promise
  }
  const pending = change('update', second)
  await started.promise
  callbacks.get(second)()
  assert.equal(status().previewId, null)
  assert.equal(status().registered, first)
  manager.shutdown()
  saving.resolve('saved')
  await pending
  assert.equal(callbacks.size, 0)
  assert.equal(status().registered, null)
})
