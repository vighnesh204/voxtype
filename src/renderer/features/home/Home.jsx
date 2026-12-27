import { useState } from 'react'
import { speechModelStatus } from '../../../core/features.js'
import { Icon } from '../../components/Icon.jsx'
import { Shortcut } from '../../components/Controls.jsx'
import { VoiceVisualization } from '../../components/voice/VoiceVisualization.jsx'
import { FloatingWidgetPreview } from '../../components/voice/FloatingWidgetPreview.jsx'
import { ModeSelector } from '../writing-modes/WritingModes.jsx'

export function Home({ mode, setMode, restart, setupDisabled, shortcuts, navigate, recording }) {
  const [showWidget, setShowWidget] = useState(false)
  const preview = Boolean(shortcuts.previewId)

  return (
    <div className="home">
      <header className="home-tools">
        <ModeSelector mode={mode} setMode={setMode} />
        <button className="button" disabled={recording} onClick={() => setShowWidget(true)} aria-haspopup="dialog">
          <Icon name="wave" size={17} />Widget preview
        </button>
      </header>
      <section className="hero">
        <VoiceVisualization state={preview ? 'preview' : 'idle'} />
        <h1 tabIndex={-1} aria-live="polite">{preview ? 'Shortcut preview active' : 'Your voice, beautifully written.'}</h1>
        <p>{preview ? 'Microphone off. Press the shortcut again to stop this visual preview.' :
          'VoxType is designed for private, on-device voice typing. Dictation is still in development.'}</p>
        <button className="button primary explore" onClick={preview ? shortcuts.stop : restart}
          disabled={!preview && setupDisabled}>
          {preview ? 'Stop preview' : <>Review setup <Icon name="arrow" size={18} /></>}
        </button>
        <div className="shortcut-preview">
          <span role="status" className={shortcuts.registered ? 'shortcut-active' : undefined}>{shortcuts.label}</span>
          <Shortcut activation={shortcuts.registered ?? shortcuts.activation} />
          <button className="shortcut-link" onClick={() => navigate('shortcuts')}>Shortcut settings</button>
        </div>
      </section>
      <footer className="statuses">
        {!recording && <span><Icon name="micOff" size={16} />Microphone off</span>}
        <span><Icon name="box" size={16} />{speechModelStatus}</span>
      </footer>
      {showWidget && !recording && <FloatingWidgetPreview onClose={() => setShowWidget(false)} />}
    </div>
  )
}
