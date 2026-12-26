import { useEffect, useState } from 'react'

async function request(operation, argument) {
  try {
    return await window.voxtype.preferences[operation](argument)
  } catch {
    return { ok: false, code: 'unavailable' }
  }
}

function applyChange(preferences, { section, key, value }) {
  return { ...preferences, [section]: { ...preferences[section], [key]: value } }
}

export function usePreferences() {
  const [saved, setSaved] = useState(null)
  const [pending, setPending] = useState([])
  const [error, setError] = useState(null)
  const [temporary, setTemporary] = useState(false)

  useEffect(() => {
    run('get')
  }, [])

  // Main serializes operations. Keep pending control selections visible while
  // waiting, but never move a step or finish setup before its write succeeds.
  async function run(operation, argument) {
    const action = { operation, argument }
    setPending(items => [...items, action])
    const result = await request(operation, argument)
    if (result.ok) {
      setSaved(result.preferences)
      if (operation === 'get') {
        setTemporary(false)
        setError(null)
      }
    } else {
      setError({ ...result, operation })
    }
    setPending(items => items.filter(item => item !== action))
  }

  const updating = pending.some(action => action.operation !== 'update')
  const busy = pending.length > 0
  const preferences = pending.reduce((state, action) =>
    action.operation === 'update' ? applyChange(state, action.argument) : state, saved)

  function update(section, key, value) {
    if (updating || preferences[section][key] === value) return
    const patch = { section, key, value }
    if (temporary) setSaved(previous => applyChange(previous, patch))
    else if (!error) run('update', patch)
  }

  async function openTemporarily() {
    const action = { operation: 'temporary' }
    setPending(items => [...items, action])
    try {
      const result = await window.voxtype.shortcuts.enterTemporary()
      if (!result.ok) throw new Error()
      if (!saved) setSaved(error.defaults)
      setTemporary(true)
      setError(null)
    } catch {
      setError({ ...error, code: 'unavailable' })
    } finally {
      setPending(items => items.filter(item => item !== action))
    }
  }

  return {
    preferences, busy, error, temporary, update,
    openTemporarily,
    reload: () => !busy && run('get'),
    dismiss: () => setError(null),
    changeSetup: (operation, step) => {
      if (!busy && !error && !temporary) run(operation, step)
    },
  }
}
