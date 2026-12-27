const { defaultShortcut, validShortcut } = require('../../src/core/shortcuts.js')
const { createPreview } = require('../../src/core/preview.js')

// All configuration transactions run inside the preferences service queue.
function createShortcutManager({ adapter, isReady, recording, canPreview = () => true, notify = () => {}, clock }) {
  let config = defaultShortcut
  let active = null
  let error = null
  let registering = false
  let revision = 0
  let closed = false
  const owned = new Set()
  const preview = createPreview(publish, clock)

  function status() {
    return {
      ...config, ...recording?.authorization(), revision, registering, error,
      registered: active?.key ?? null,
      previewId: preview.id,
    }
  }

  function publish() {
    revision++
    if (!closed) notify(status())
  }

  function release(binding) {
    if (!owned.has(binding)) return
    try {
      adapter.unregister(binding.key)
      owned.delete(binding)
    } catch {
      // Keep its callback inert and retry cleanup on shutdown.
      error = 'cleanup'
    }
  }

  function acquire(key) {
    if (active?.key === key) return active
    const binding = { key }
    try {
      if (!isReady() || [...owned].some(item => item.key === key)) {
        error = 'failed'
        return null
      }
      const ok = adapter.register(key, () => {
        // A pending replacement and stale callbacks cannot activate a session.
        if (closed || active !== binding) return
        if (config.behavior === 'record') recording?.toggle()
        else if (canPreview()) preview.toggle()
      })
      if (ok !== true) {
        error = 'conflict'
        return null
      }
      owned.add(binding)
      return binding
    } catch {
      error = 'failed'
      return null
    }
  }

  function apply(next, binding) {
    if (next.behavior !== config.behavior || active !== binding) {
      recording?.disarm()
      preview.cancel()
    }
    config = { ...next }
    const previous = active
    active = binding
    if (previous !== binding) {
      release(previous)
    }
    publish()
  }

  // A disk reload is authoritative, even if the saved key is now occupied.
  function restore(saved) {
    if (closed) return
    error = null
    if (!validShortcut(saved)) {
      error = 'invalid'
      return apply(defaultShortcut, null)
    }
    apply(saved, saved.enabled ? acquire(saved.activation) : null)
  }

  async function change(next, persist, consent = false) {
    if (closed || !validShortcut(next)) throw new Error('Invalid shortcut request')
    const arm = consent && next.behavior === 'record'
    if (arm && (!active || !recording?.canArm())) {
      error = 'test'
      publish()
      return
    }
    if (!next.enabled || next.behavior === 'preview') recording?.disarm()
    error = null
    registering = next.enabled && active?.key !== next.activation
    if (registering) publish()
    const candidate = next.enabled ? acquire(next.activation) : null
    if (next.enabled && !candidate) {
      registering = false
      publish()
      return
    }
    try {
      await persist()
    } catch {
      error = 'storage'
      if (candidate !== active) release(candidate)
      registering = false
      publish()
      return
    }
    registering = false
    if (!closed) {
      apply(next, candidate)
      if (arm) {
        recording.arm()
        publish()
      }
    }
  }

  function shutdown() {
    closed = true
    active = null
    preview.cancel()
    for (const binding of owned) release(binding)
  }

  return { status, restore, change, stop: preview.cancel, shutdown, publish }
}

module.exports = { createShortcutManager }
