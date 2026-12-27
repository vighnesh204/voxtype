import { useEffect, useState } from 'react'
import { defaultShortcut } from '../../../core/shortcuts.js'
import { shortcutRegistration } from '../../../core/features.js'

export function useShortcuts() {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  function receive(next) {
    // A delayed invoke reply must not overwrite a newer push event.
    setStatus(previous => !previous || next.revision >= previous.revision ? next : previous)
    setFailure(null)
  }

  useEffect(() => {
    let mounted = true
    const api = window.voxtype.shortcuts
    const unsubscribe = api.subscribe(receive)
    api.getStatus().then(result => {
      if (!mounted) return
      if (result.ok) receive(result.status)
      else setFailure('unavailable')
    }).catch(() => { if (mounted) setFailure('unavailable') })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  async function run(operation, ...args) {
    const changing = operation !== 'stop'
    if (changing) setBusy(true)
    try {
      const result = await window.voxtype.shortcuts[operation](...args)
      if (result.status) receive(result.status)
      else setFailure(result.code)
    } catch {
      setFailure('unavailable')
    } finally {
      if (changing) setBusy(false)
    }
  }

  return {
    ...(status ?? defaultShortcut),
    busy: busy || !status || status.registering,
    error: failure ?? status?.error,
    label: failure ? 'Status unavailable' : status ? shortcutRegistration(status) : 'Checking…',
    setEnabled: enabled => run(enabled ? 'enable' : 'disable'),
    select: key => run('update', key),
    setBehavior: behavior => run('behavior', behavior),
    stop: () => run('stop', status.previewId),
  }
}
