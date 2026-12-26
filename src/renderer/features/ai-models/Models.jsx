import { PageHeader } from '../../components/Controls.jsx'
import { Icon } from '../../components/Icon.jsx'

const speechModels = [
  ['Whisper Tiny', 'Lowest demand', 'For devices with limited resources.'],
  ['Whisper Base', 'Moderate demand', 'For everyday multilingual dictation.'],
  ['Whisper Small', 'Higher demand', 'For dictation on more capable devices.'],
]

function ModelRow({ name, resources, description }) {
  return (
    <li className="model">
      <div>
        <h3>{name}</h3>
        <p>{description}</p>
        <small>{resources}</small>
      </div>
      <span className="badge">Not installed</span>
      <button className="button" disabled aria-label={'Download ' + name} aria-describedby="download-note">
        <Icon name="download" size={16} />Download
      </button>
    </li>
  )
}

export function Models() {
  return (
    <div className="page">
      <PageHeader title="AI Models" description="Local models for speech recognition and optional rewriting." />
      <p className="notice" id="download-note">
        <Icon name="box" size={18} />Model downloads are unavailable in this preview. Nothing is installed.
      </p>
      <section className="model-group">
        <h2>Speech recognition</h2>
        <ul>
          {speechModels.map(([name, resources, description]) => (
            <ModelRow key={name} name={name} resources={resources} description={description} />
          ))}
        </ul>
      </section>
      <section className="model-group">
        <h2>Text processing</h2>
        <ul>
          <ModelRow name="Qwen3 1.7B" resources="Additional memory and compute"
            description="Optional rewriting for Professional mode." />
        </ul>
      </section>
    </div>
  )
}
