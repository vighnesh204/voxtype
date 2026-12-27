import { Dialog } from '../../components/Controls.jsx'
import { VoiceVisualization } from '../../components/voice/VoiceVisualization.jsx'
import { microphoneStatus } from '../../../core/features.js'
import { useEffect } from 'react'

const feedback = {
  ok: 'Audio captured successfully.',
  short: 'Recording was too short. Try at least one second.',
  silent: 'No audio detected. Check the input or speak closer to the microphone.',
  empty: 'No audio detected. Check the selected input.',
  cancelled: 'Audio test cancelled.',
  denied: 'Microphone access was denied. Check microphone permission for desktop apps before retrying.',
  missing: 'No available microphone. Connect an input and refresh the list.',
  unavailable: 'Microphone unavailable. Check the device and whether another app is using it.',
  changed: 'Audio devices changed. Refresh inputs and select your microphone again.',
  disconnected: 'Microphone disconnected. Reconnect it and try again.',
  constraints: 'This input is unavailable. Refresh the list and choose a supported device.',
  unsupported: 'This device or runtime does not support the audio test.',
  timeout: 'Microphone access timed out. Retry when ready.',
  pending: 'A previous microphone request is still closing. Wait before retrying.',
  busy: 'Stop any preview and retry with VoxType visible. The recording widget must be able to open.',
  invalid: 'The microphone returned invalid audio. Try another input.',
  processing: 'Audio processing stopped unexpectedly. Try the test again.',
}

function duration(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
}

export function MicrophoneSettings({ previewId, mic }) {
  useEffect(() => () => mic.cancelManual(), [])
  const active = mic.status === 'capturing'
  const open = active || mic.status === 'requesting' || mic.status === 'finalizing'
  const status = mic.opening ? 'Microphone active · Preparing test' : microphoneStatus(mic.status, mic.permission)
  const missing = mic.selected && !mic.devices.some(device => device.id === mic.selected)

  return (
    <section className="setting microphone" aria-labelledby="mic-title">
      <div>
        <h2 id="mic-title">Microphone</h2>
        <p id="mic-privacy">Microphone audio is processed locally in memory. This test does not save or upload your recording.</p>
        <p>Start the test to request access. Device names may be hidden until you allow access.</p>
      </div>
      <div className="mic-options">
        <label>Audio input
          <select value={mic.selected} disabled={open} onChange={event => mic.select(event.target.value)}>
            <option value="">Default microphone</option>
            {missing && <option value={mic.selected} disabled>Selected input unavailable</option>}
            {mic.devices.map(({ id, label }, index) =>
              <option key={id || index} disabled={!id} value={id || 'hidden-' + index}>{label}</option>)}
          </select>
        </label>
        <button className="button" disabled={open} onClick={mic.refresh}>Refresh inputs</button>
        <button className="button primary" disabled={open || Boolean(previewId || missing)}
          aria-describedby="mic-privacy" aria-haspopup="dialog" onClick={mic.start}>Start audio test</button>
      </div>
      <div className="mic-status" role="status">
        {previewId && <p>Stop the shortcut preview before testing your microphone.</p>}
        {mic.message && <p>{mic.message}</p>}
        {!open && <p>{status}{mic.reason && !status.startsWith('Microphone off') && ' · Microphone off'}</p>}
        {!open && mic.reason && <p>{feedback[mic.reason]}
          {mic.seconds > 0 && ' Duration ' + duration(mic.seconds) + '.'}
          {mic.clipped && ' Clipping detected. Try speaking farther from the microphone.'}
          {(mic.status === 'completed' || mic.reason === 'invalid') && ' Audio discarded.'}</p>}
      </div>
      {open && !mic.shortcut && (
        <Dialog title="Microphone test" onClose={mic.cancel}>
          <div className="mic-live" data-energy={Math.round(mic.level * 4)}>
            <VoiceVisualization state={active ? 'capture' : 'idle'} />
            <strong role="status">{active ? 'Microphone active · Recording test' : status}</strong>
            <span role="timer">{duration(mic.seconds)} / 01:30</span>
            <label>Input level
              <meter min="0" max="100" value={Math.round(mic.level * 100)} />
              <span>{Math.round(mic.level * 100)}%</span>
            </label>
            {mic.warning && <p role="alert">10 seconds remaining. The test stops at 90 seconds.</p>}
          </div>
          <div className="actions">
            <button className="button" onClick={mic.cancel}>Cancel</button>
            <button className="button primary" disabled={!active} onClick={mic.stop}>Stop</button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
