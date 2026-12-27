import { useEffect, useState } from 'react'
import { TranscriptionPreview } from '../transcription/TranscriptionPreview.jsx'
import { speechModelStatus } from '../../../core/features.js'
import { Icon } from '../../components/Icon.jsx'
import { Shortcut } from '../../components/Controls.jsx'
import { VoiceVisualization } from '../../components/voice/VoiceVisualization.jsx'
import { FloatingWidgetPreview } from '../../components/voice/FloatingWidgetPreview.jsx'
import { ModeSelector } from '../writing-modes/WritingModes.jsx'

export function Home({ mode, mic, setMode, restart, setupDisabled, shortcuts, navigate, recording }) {
  const [status, setStatus] = useState('checking')
  const [check, setCheck] = useState(0)
  useEffect(() => {
    let active = true
    setStatus('checking')
    window.voxtype.transcription.getStatus().then(reply => {
      if (active) setStatus(reply.ok ? reply.status : 'error')
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [check])
  useEffect(() => () => mic.clearSpeech(), [])
  const { phase } = mic.speech
  const ready = status === 'ready'
  const pending = ['requesting', 'recording', 'processing', 'transcribing', 'formatting'].includes(phase)
  const [showWidget, setShowWidget] = useState(false)
  const preview = Boolean(shortcuts.previewId)

  return (
    <div className="home">
      <header className="home-tools">
        <ModeSelector mode={mode} setMode={setMode} />
        <button className="button" disabled={recording || pending} onClick={() => setShowWidget(true)} aria-haspopup="dialog">
          <Icon name="wave" size={17} />Widget preview
        </button>
      </header>
      <section className="hero">
        <VoiceVisualization state={preview ? 'preview' : 'idle'} />
        <h1 tabIndex={-1} aria-live="polite">{preview ? 'Shortcut preview active' :
          phase === 'completed' ? 'Review your dictation' : 'Your voice, beautifully written.'}</h1>
        <p>{preview ? 'Microphone off. Press the shortcut again to stop this visual preview.' :
          mode === 'professional' ? 'Choose Natural, Clean or Developer for local dictation.' :
          phase === 'completed' ? 'Edits stay here until you clear them or leave Home.' :
          ready ? 'Dictation stays on this device. Review your text here before using it.' :
          'Local dictation needs a verified engine and model.'}</p>
        {!preview && <TranscriptionPreview {...(phase !== 'idle' ? mic.speech :
          ready ? { phase: mode === 'professional' ? 'idle' : 'ready' } :
            { phase: status === 'checking' ? 'checking' : 'error', code: status })}
          onCancel={pending ? mic.cancel : undefined} onClear={mic.clearSpeech} />}
        {preview ? <button className="button primary explore" onClick={shortcuts.stop}>Stop preview</button> :
          <div className="toolbar explore">
            {phase === 'recording' && <button className="button primary" onClick={mic.stop}>Stop recording</button>}
            {!pending && ready && phase !== 'completed' &&
              <button className="button primary" disabled={recording || setupDisabled || mode === 'professional'} onClick={mic.dictate}>
                {phase === 'error' ? 'Retry dictation' : 'Start dictation'}
              </button>}
            {!pending && !ready && status !== 'checking' &&
              <button className="button" onClick={() => setCheck(check + 1)}>Check again</button>}
            {!pending && phase !== 'completed' && <button className={'button' + (ready ? '' : ' primary')}
              disabled={setupDisabled || recording} onClick={restart}>Review setup <Icon name="arrow" size={18} /></button>}
          </div>}
        <div className="shortcut-preview">
          <span role="status" className={shortcuts.registered ? 'shortcut-active' : undefined}>{shortcuts.label}</span>
          <Shortcut activation={shortcuts.registered ?? shortcuts.activation} />
          <button className="shortcut-link" onClick={() => navigate('shortcuts')}>Shortcut settings</button>
        </div>
      </section>
      <footer className="statuses">
        {!recording && !['requesting', 'recording'].includes(phase) && <span><Icon name="micOff" size={16} />Microphone off</span>}
        <span><Icon name="box" size={16} />{ready ? 'Whisper Tiny · Local' :
          status === 'verification-required' ? 'Verification required' : speechModelStatus}</span>
      </footer>
      {showWidget && !recording && <FloatingWidgetPreview onClose={() => setShowWidget(false)} />}
    </div>
  )
}
