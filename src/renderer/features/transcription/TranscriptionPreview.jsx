const failures = {
  'engine-unavailable': 'Speech engine unavailable',
  'model-unavailable': 'A local speech model is required.',
  'verification-required': 'The speech engine and model need verification.',
  incompatible: 'The model and speech engine are incompatible.',
  'invalid-audio': 'The audio format is unsupported. Record again.',
  'invalid-request': 'The recording request was invalid. Record again.',
  'unsupported-language': 'The selected input language is unsupported.',
  empty: 'No audio detected.',
  short: 'The recording was too short. Try a longer clip.',
  silent: 'No speech detected.',
  'no-speech': 'No speech detected.',
  busy: 'Another transcription is in progress.',
  timeout: 'Transcription timed out. Try a shorter recording.',
  'initialization-failed': 'The speech engine could not start.',
  'invalid-result': 'The speech engine returned an invalid result.',
  'stale-session': 'This recording has expired.',
  'stale-result': 'The result belongs to a different recording.',
  shutdown: 'Speech recognition is shutting down.',
}

const stages = {
  validating: 'Checking audio…',
  checking: 'Checking speech engine…',
  preparing: 'Preparing transcription…',
  transcribing: 'Transcribing locally…',
  cancelled: 'Transcription cancelled.',
  completed: 'Transcription',
}

export function TranscriptionPreview({ phase, code, result, onCancel }) {
  if (phase === 'idle') return null
  const text = phase === 'completed' && typeof result?.text === 'string' ? result.text : ''
  const message = phase === 'error'
    ? Object.hasOwn(failures, code) ? failures[code] : 'Speech recognition failed. Please try again.'
    : phase === 'completed' && !text.trim() ? failures['no-speech'] : stages[phase]
  const pending = ['validating', 'checking', 'preparing', 'transcribing'].includes(phase)
  return (
    <section className="notice speech-preview" aria-label="Offline speech recognition">
      <div role="status">
        <strong>{message}</strong>
        {code === 'engine-unavailable' &&
          <p>Offline speech recognition requires a verified local speech engine and language model.</p>}
      </div>
      {text.trim() && <p className="transcript" dir="auto">{text}</p>}
      {pending && onCancel && <button className="button" onClick={onCancel}>Cancel transcription</button>}
    </section>
  )
}
