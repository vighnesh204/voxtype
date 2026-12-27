import { accelerators, defaultShortcut, shortcutLabel } from '../../../core/shortcuts.js'
import { previewTimeout } from '../../../core/preview.js'

const messages = {
  test: 'Complete a successful microphone test and check access before enabling recording.',
  conflict: 'Shortcut unavailable. Another application may be using it. Choose another combination or try again.',
  failed: 'Registration failed. Try again or choose a different shortcut.',
  storage: 'Could not save the change. Check local storage and reload settings before retrying.',
  cleanup: 'VoxType could not release a previous shortcut. Quit and reopen the app.',
  payload: 'Choose a supported shortcut.',
}

export function ShortcutSettings({ shortcuts, disabled, temporary, reload }) {
  const { enabled, activation, registered, label, error, busy, previewId, select, setEnabled, stop } = shortcuts
  const locked = disabled || busy

  return (
    <section className="setting shortcut-settings" tabIndex={-1} id="shortcuts" aria-labelledby="shortcut-heading">
      <div>
        <h2 id="shortcut-heading">Keyboard shortcuts</h2>
        <p id="shortcut-scope">VoxType can respond to this shortcut while you are using other applications. Only the selected shortcut is registered.</p>
        <p id="shortcut-preview">Preview only keeps the microphone off. Recording requires a successful audio test and separate approval each time you open VoxType.</p>
      </div>
      <label className="shortcut-switch">
        <input type="checkbox" role="switch" checked={enabled} disabled={locked}
          aria-describedby="shortcut-scope shortcut-preview" onChange={event => setEnabled(event.target.checked)} />
        Enable global shortcut
      </label>
      <div className="shortcut-options">
        <label>Shortcut
          <select disabled={locked} value={activation} onChange={event => select(event.target.value)}>
            {accelerators.map(key => <option key={key} value={key}>{shortcutLabel(key)}</option>)}
          </select>
        </label>
        <button className="button" disabled={locked || activation === defaultShortcut.activation}
          onClick={() => select(defaultShortcut.activation)}>Restore default shortcut</button>
      </div>
      <div className="shortcut-feedback">
        <p id="record-consent">When enabled, this shortcut can activate your microphone while you are using other applications. A visible recording widget will appear.</p>
        <p>Recording uses the last successfully tested input. Audio is discarded after validation.</p>
        <label className="shortcut-switch">
          <input type="checkbox" role="switch" checked={shortcuts.behavior === 'record'}
            aria-describedby="record-consent" disabled={locked || (shortcuts.behavior !== 'record' &&
              (!registered || !shortcuts.permitted || Boolean(previewId)))}
            onChange={event => shortcuts.setBehavior(event.target.checked ? 'record' : 'preview')} />
          Start and stop voice recording
        </label>
        <p role="status">{shortcuts.armed ? 'Recording enabled for this run. Press once to start and again to stop.' :
          shortcuts.behavior === 'record' ? 'Recording paused. Test the microphone, then enable recording for this run.' :
          'Preview only · Press once to start and again to stop. Previews end after ' + previewTimeout / 1000 + ' seconds.'}</p>
        {!shortcuts.permitted && <p>{shortcuts.tested ? 'Check Windows microphone access and test again.' :
          'Complete a microphone test above to unlock recording.'}</p>}
        {shortcuts.behavior === 'record' && !shortcuts.armed &&
          <button className="button" disabled={locked || !registered || !shortcuts.permitted}
            onClick={() => shortcuts.setBehavior('record')}>Enable recording for this run</button>}
        <p role="status" className={registered ? 'shortcut-active' : undefined}>
          {label}{registered && ' · ' + shortcutLabel(registered)}
          {previewId && ' · Shortcut preview active · Microphone off'}
        </p>
        {temporary && <p>Reload saved settings to manage shortcuts.</p>}
        {error && <p role="alert">{messages[error] ?? 'Shortcut controls are unavailable. Reopen VoxType to retry.'}
          {registered && error !== 'cleanup' && ' Your previous shortcut is still active.'}</p>}
        {error === 'storage' &&
          <button className="button" disabled={locked} onClick={reload}>Reload saved settings</button>}
        {enabled && !registered && !busy && error !== 'storage' &&
          <button className="button" disabled={locked} onClick={() => setEnabled(true)}>Retry registration</button>}
        {previewId && <button className="button" onClick={stop}>Stop preview</button>}
      </div>
    </section>
  )
}
