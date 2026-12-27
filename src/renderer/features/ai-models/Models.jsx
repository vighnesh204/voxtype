import { useEffect, useState } from 'react'
import { speechModels } from '../../../core/transcription/catalog.js'
import { PageHeader } from '../../components/Controls.jsx'
import { Icon } from '../../components/Icon.jsx'
import { TranscriptionPreview } from '../transcription/TranscriptionPreview.jsx'

function ModelRow({ name, description, recommended, multilingual, installed, verified }) {
  return (
    <li className="model">
      <div>
        <h3>{name}{multilingual && ' · Multilingual'}</h3>
        <p>{description}</p>
        {recommended && <small className="recommended">Initial CPU candidate · Accuracy unverified</small>}
      </div>
      <span className="badge">{!installed ? 'Not installed' : verified ? 'Verified' : 'Verification required'}</span>
      <button className="button" disabled aria-label={'Download ' + name} aria-describedby="download-note">
        <Icon name="download" size={16} />Download
      </button>
    </li>
  )
}

export function Models() {
  const [status, setStatus] = useState('checking')
  useEffect(() => {
    let mounted = true
    async function refresh() {
      try {
        const response = await window.voxtype.transcription.getStatus()
        if (mounted) setStatus(response.ok ? response.status : 'error')
      } catch {
        if (mounted) setStatus('error')
      }
    }
    refresh()
    return () => { mounted = false }
  }, [])

  return (
    <div className="page">
      <PageHeader title="AI Models" description="Speech models turn recorded audio into text. VoxType is designed to process it locally, without an account or API key." />
      <TranscriptionPreview phase={['checking', 'ready'].includes(status) ? status : 'error'} code={status} />
      <section className="model-group" aria-labelledby="speech-models">
        <h2 id="speech-models">Planned speech models</h2>
        <p id="download-note">Downloads and installation are unavailable in this build.</p>
        <ul>
          {speechModels.map(model => (
            <ModelRow key={model.id} {...model} description={model.intendedUse}
              recommended={model.id === 'whisper-tiny'}
              installed={model.id === 'whisper-tiny' && ['ready', 'verification-required'].includes(status)}
              verified={model.id === 'whisper-tiny' && status === 'ready'} />
          ))}
        </ul>
      </section>
      <section className="model-group">
        <h2>Text processing</h2>
        <ul>
          <ModelRow name="Qwen3 1.7B" description="Optional rewriting for Professional mode." />
        </ul>
      </section>
    </div>
  )
}
