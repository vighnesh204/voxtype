import { useState } from 'react'
import { Dialog, PageHeader } from '../../components/Controls.jsx'
import { ShortcutSettings } from '../shortcuts/ShortcutSettings.jsx'
import { MicrophoneSettings } from '../microphone/MicrophoneSettings.jsx'
import { LanguageFields } from '../../preferences/LanguageFields.jsx'
import { BrandMark, Icon } from '../../components/Icon.jsx'
import { appMetadata } from '../../../core/metadata.js'
import { speechModelStatus } from '../../../core/features.js'
import { themes } from '../../components/Sidebar.jsx'
import { ModeSelector } from '../writing-modes/WritingModes.jsx'
import { developerLabels, ruleLabels } from '../../../core/formatting/config.js'

function Setting({ title, description, children, id }) {
  return (
    <section className="setting" id={id} tabIndex={id ? -1 : undefined}>
      <div><h2>{title}</h2><p>{description}</p></div>
      {children}
    </section>
  )
}

function About({ temporary, error }) {
  const { name, version, channel, description, processing, dictationStatus } = appMetadata
  const storage = temporary ? 'Temporary session' : error ? 'Check storage notice' : 'Local storage'
  return (
    <section className="about" aria-labelledby="about-title">
      <div className="about-heading">
        <BrandMark />
        <h2 id="about-title">About {name}</h2>
        <span>v{version}</span>
        <span className="badge">{channel}</span>
      </div>
      <p>{description}. {processing}</p>
      <dl>
        <div><dt>Preferences</dt><dd>{storage}</dd></div>
        <div><dt>Dictation</dt><dd>{dictationStatus}</dd></div>
      </dl>
    </section>
  )
}

export function Settings({ store, navigate, setupDisabled, shortcuts, mic }) {
  const { preferences, update, changeSetup, temporary } = store
  const { appearance, language, writing } = preferences
  const [confirmReset, setConfirmReset] = useState(false)
  const close = () => setConfirmReset(false)

  return (
    <div className="page">
      <PageHeader title="Settings" description={temporary ? 'Changes are temporary.' : 'Manage your local preferences.'} />
      <Setting title="General" description="Startup preferences are unavailable in this preview.">
        <label className="disabled"><input type="checkbox" disabled />Launch at startup</label>
      </Setting>
      <Setting title="Appearance" description="System follows your device theme.">
        <div className="segmented" role="group" aria-label="Appearance">
          {themes.map(name => (
            <button key={name} aria-pressed={appearance.theme === name} onClick={() => update('appearance', 'theme', name)}>
              <Icon name={name} size={16} />{name}
            </button>
          ))}
        </div>
      </Setting>
      <Setting title="Languages" description="Transcription and language conversion are not available yet.">
        <LanguageFields language={language} update={update} />
      </Setting>
      <MicrophoneSettings previewId={shortcuts.previewId} mic={mic} />
      <ShortcutSettings shortcuts={shortcuts} disabled={setupDisabled} temporary={temporary} reload={store.reload} />
      <Setting title="Writing preferences" description="Choose the default mode for the formatting playground.">
        <ModeSelector mode={writing.mode} setMode={value => update('writing', 'mode', value)} />
      </Setting>
      <Setting title="Formatting" description="Clean uses all selected rules. Natural uses dictionary and whitespace. Developer uses dictionary and the options below. Protected values are always checked.">
        <div className="format-options">
          {Object.entries(ruleLabels).map(([key, label]) => (
            <label className="shortcut-switch" key={key}>
              <input type="checkbox" checked={preferences.formatting[key]}
                onChange={event => update('formatting', key, event.target.checked)} />
              {label}
            </label>
          ))}
        </div>
      </Setting>
      <Setting title="Developer formatting" description="Only in Developer mode. Personal vocabulary takes priority over built-in terms.">
        <div className="format-options">
          {Object.entries(developerLabels).map(([key, label]) => (
            <label className="shortcut-switch" key={key}>
              <input type="checkbox" checked={preferences.developer[key]}
                onChange={event => update('developer', key, event.target.checked)} />
              {label}
            </label>
          ))}
        </div>
      </Setting>
      <Setting title="AI models" description={speechModelStatus}>
        <button className="button" onClick={() => navigate('models')}>View models <Icon name="arrow" size={16} /></button>
      </Setting>
      <Setting id="privacy" title="Privacy" description="History and audio retention are off.">
        <label className="disabled"><input type="checkbox" disabled />Save history</label>
      </Setting>
      <Setting title="Manage preferences" description={temporary ? 'Reload saved settings to manage setup.' : 'Review your choices or restore the defaults.'}>
        <div className="notice-actions">
          <button className="button" disabled={setupDisabled} onClick={() => changeSetup('restart')}>Run onboarding again</button>
          <button className="button" disabled={setupDisabled || shortcuts.busy} onClick={() => setConfirmReset(true)}>Reset preferences</button>
        </div>
      </Setting>
      <About temporary={temporary} error={store.error} />
      {confirmReset && (
        <Dialog title="Reset preferences?" onClose={close}>
          <p>Stop any shortcut recording or preview, disable the shortcut and restore its default combination and preview mode. Restore the system theme, expanded sidebar, automatic input, original language output and Natural writing mode. Setup will restart at Welcome.</p>
          <p>Formatting rules return to defaults. History and audio retention stay off. Dictionary entries, models and other files are untouched.</p>
          <div className="actions">
            <button className="button" onClick={close}>Cancel</button>
            <button className="button danger" disabled={setupDisabled} onClick={() => {
              close()
              changeSetup('reset')
            }}>Reset preferences</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
