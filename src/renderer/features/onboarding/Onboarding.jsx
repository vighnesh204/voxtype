import { BrandMark, Icon } from '../../components/Icon.jsx'
import { VoiceVisualization } from '../../components/voice/VoiceVisualization.jsx'
import { inputs, outputs, LanguageFields } from '../../preferences/LanguageFields.jsx'
import { ModeChoices } from '../writing-modes/WritingModes.jsx'
import { dictationStatus, features } from '../../../core/features.js'

const headings = [
  'Welcome to VoxType',
  'How do you usually speak?',
  'Make VoxType yours',
  'Your preferences are ready',
]

function Summary({ preferences, recording }) {
  const { language, appearance, writing } = preferences
  return (
    <>
      <dl className="summary">
        <div><dt>Input language</dt><dd>{inputs[language.input]}</dd></div>
        <div><dt>Output language</dt><dd>{outputs[language.output]}</dd></div>
        <div><dt>Writing mode</dt><dd>{writing.mode}{writing.mode === 'professional' && features.rewriting.model === 'missing' && ' (model required)'}</dd></div>
        <div><dt>Appearance</dt><dd>{appearance.theme}</dd></div>
        <div><dt>Privacy</dt><dd>History off · Audio retention off</dd></div>
      </dl>
      <ul className="pending-setup">
        {!recording && <li><Icon name="micOff" size={17} />Microphone off · Optional test in Settings</li>}
        {features.transcription.model === 'missing' && <li><Icon name="box" size={17} />Speech recognition model not installed</li>}
        {dictationStatus !== 'Available' && <li><Icon name="lock" size={17} />Dictation not available yet</li>}
      </ul>
    </>
  )
}

export function Onboarding({ store, setMode, recording }) {
  const { preferences, busy, error, update, changeSetup } = store
  const step = preferences.onboarding.currentStep
  const last = step === headings.length - 1
  const disabled = busy || Boolean(error)

  return (
    <div className="setup" data-step={step}>
      <header className="setup-top">
        <div className="brand"><BrandMark />VoxType</div>
        <div className="setup-progress">
          <span id="step-label">Step {step + 1} of {headings.length}</span>
          <progress value={step + 1} max={headings.length} aria-label="Setup progress" />
        </div>
      </header>

      <section className="setup-body">
        {step === 0 && <VoiceVisualization />}
        <h1 tabIndex={-1} aria-describedby="step-label">{headings[step]}</h1>
        {step === 0 && (
          <>
            <p className="tagline">Your voice, beautifully written.</p>
            <p>VoxType is designed to process speech offline on your device, without an account. Choose your preferences now. Dictation is still in development.</p>
          </>
        )}
        {step === 1 && (
          <>
            <p>Choose how you speak and how you’d like your words written.</p>
            <LanguageFields language={preferences.language} update={update} />
            <p className="setup-hint">Transcription and language conversion will need local speech and AI engines. Neither is available yet.</p>
          </>
        )}
        {step === 2 && (
          <>
            <p>Choose a default writing mode. These examples are prewritten.</p>
            <ModeChoices mode={preferences.writing.mode} setMode={setMode} />
          </>
        )}
        {last && <Summary preferences={preferences} recording={recording} />}

        <footer className="setup-actions">
          {step > 0 && (
            <button className="button" disabled={disabled} onClick={() => changeSetup('step', step - 1)}>
              <Icon name="back" size={17} />Back
            </button>
          )}
          <button className="button primary" disabled={disabled}
            onClick={() => last ? changeSetup('complete') : changeSetup('step', step + 1)}>
            {last ? 'Continue to VoxType' : step === 0 ? 'Get started' : 'Continue'}
            <Icon name="arrow" size={17} />
          </button>
        </footer>
      </section>
    </div>
  )
}
