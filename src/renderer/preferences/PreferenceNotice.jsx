const reasons = {
  invalid: 'The preferences file is damaged or contains invalid values.',
  unsupported: 'These preferences were saved by a newer version of VoxType.',
  unsafe: 'The preferences location is unsafe. Use a regular project folder and file without links.',
  changed: 'The file changed outside this window. Reload before making further changes.',
  pending: 'Another save may be running. If this persists, close all VoxType windows and rename preferences.pending in .voxtype-data before reopening.',
  payload: 'That preference or setup step is invalid.',
  denied: 'This window cannot access preferences.',
  unavailable: 'Check that the local preferences folder is readable and writable.',
}

export function PreferenceNotice({ store }) {
  const { temporary, error, preferences, busy } = store
  if (!error && !temporary) return null

  if (!error) {
    return (
      <div className="preference-notice" role="status">
        <p>Temporary session. Reloading discards temporary settings.</p>
        <button className="button" disabled={busy} onClick={store.reload}>Reload saved settings</button>
      </div>
    )
  }

  const loading = error.operation === 'get'
  const canDismiss = temporary || (preferences && !loading && error.code !== 'changed')
  return (
    <div className="preference-notice">
      <div role="alert">
        <strong>{loading ? 'Preferences could not be loaded.' : 'Your change was not saved.'}</strong>
        <p>{reasons[error.code] ?? reasons.unavailable}</p>
        {['invalid', 'unsupported'].includes(error.code) &&
          <p>The file is untouched. Restore a compatible copy or rename preferences.json in .voxtype-data, then retry.</p>}
      </div>
      <div className="notice-actions">
        {canDismiss && <button className="button" disabled={busy} onClick={store.dismiss}>Dismiss</button>}
        {(preferences || error.defaults) && !temporary &&
          <button className="button" disabled={busy} onClick={store.openTemporarily}>Open temporarily</button>}
        <button className="button primary" disabled={busy} onClick={store.reload}>
          {loading ? 'Retry loading' : 'Reload settings'}
        </button>
      </div>
    </div>
  )
}
