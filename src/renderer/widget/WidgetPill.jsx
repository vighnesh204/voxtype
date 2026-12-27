import { Icon } from '../components/Icon.jsx'

const results = {
  ok: 'Audio captured and discarded',
  silent: 'No audio detected.',
  empty: 'No audio detected.',
  short: 'Too short. Try a longer clip.',
  denied: 'Mic access denied. Check Settings.',
  missing: 'Connect a microphone and retry.',
  disconnected: 'Mic disconnected. Reconnect it.',
  changed: 'Input changed. Check Settings.',
  setup: 'Test and enable mic in Settings.',
  cancelled: 'Cancelled',
}

function Waveform({ level }) {
  const heights = [5, 11, 16, 9, 21, 32, 22, 15, 9, 18, 25, 13, 8, 17, 27, 21, 15, 8, 13, 6]
  return (
    <svg className="pill-wave" viewBox="0 0 100 38" aria-hidden="true">
      {heights.map((height, i) => {
        const amplitude = 1 + height * Math.sqrt(level)
        return <rect key={i} x={i * 5 + 1} y={(38 - amplitude) / 2} width="3" height={amplitude} rx="1.5" />
      })}
    </svg>
  )
}

export function WidgetPill({ state, stop, cancel }) {
  const { phase, seconds, level, reason } = state
  const preview = phase === 'preview'
  const active = phase === 'capturing'
  const waiting = phase === 'requesting' || phase === 'opening'
  const terminal = phase === 'result' || phase === 'setup'
  const warning = active && seconds >= 80
  const message = phase === 'setup' ? results.setup : terminal ? results[reason] ?? 'Audio failed. Check Settings.' :
    waiting ? (phase === 'opening' ? 'Mic on · Starting…' : 'Requesting microphone…') : 'Checking audio…'
  const duration = [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
  return (
    <div className="voice-pill" data-warning={warning || undefined} aria-label="VoxType voice controls" role="group">
      {!terminal && <button aria-label={preview ? 'Cancel preview' : 'Cancel recording'} title="Cancel" onClick={cancel}>
        <Icon name="close" size={18} />
      </button>}
      {active || preview ? <>
        <span className="pill-live" role="status" aria-label={preview ? 'Preview · microphone off' : 'Microphone recording'}>
          <Icon name={preview ? 'micOff' : 'mic'} size={16} />
          {preview ? 'Demo' : 'REC'}
        </span>
        <Waveform level={level} />
        <span className="pill-level" aria-hidden="true">{Math.round(level * 100)}%</span>
        <span className="pill-clock">
          <span role="timer" className="pill-time">{duration}</span>
          {warning && <span className="pill-countdown" role="timer">{Math.max(0, 90 - Math.floor(seconds))}s left</span>}
        </span>
        <button className="pill-stop" aria-label={preview ? 'Stop preview' : 'Stop recording'} title="Stop" onClick={stop}>
          <svg width="16" height="16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3" fill="currentColor" /></svg>
        </button>
      </> : <span className="pill-message" role="status">
        <Icon name={terminal ? (reason === 'ok' ? 'check' : 'micOff') : waiting ? 'mic' : 'wave'} size={17} />
        {message}
      </span>}
    </div>
  )
}
