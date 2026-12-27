import { Icon } from '../../components/Icon.jsx'
import { PageHeader } from '../../components/Controls.jsx'
import { features } from '../../../core/features.js'
import { FormattingPlayground } from './FormattingPlayground.jsx'

const modes = {
  natural: {
    name: 'Natural',
    description: 'Keep your own words and rhythm.',
    input: 'Haan, I’ll call you after lunch.',
    output: 'Haan, I’ll call you after lunch.',
  },
  clean: {
    name: 'Clean',
    description: 'Remove filler words and repetitions.',
    input: 'Um, can we we meet at four?',
    output: <><strong>Can we</strong> meet at four?</>,
  },
  professional: {
    name: 'Professional',
    description: 'Preview a more formal tone. Local rewriting is unavailable.',
    requiresModel: features.rewriting.model === 'missing',
    input: 'Hey, send me the notes by Friday.',
    output: <><strong>Could you please</strong> send me the notes by Friday?</>,
  },
  developer: {
    name: 'Developer',
    description: 'Format names, technical terms, routes and status codes.',
    input: 'Maine use effect fix kiya hai, deploy mat karna.',
    output: <>Maine <code>useEffect</code> fix kiya hai, deploy mat karna.</>,
  },
}

export function ModeSelector({ mode, setMode }) {
  return (
    <label className="mode-select">
      <Icon name={mode} size={18} />
      <select aria-label="Writing mode preview" value={mode} onChange={e => setMode(e.target.value)}>
        {Object.entries(modes).map(([id, item]) => (
          <option key={id} value={id}>{item.name}{item.requiresModel && ' (preview)'}</option>
        ))}
      </select>
      <Icon name="down" size={15} />
    </label>
  )
}

export function ModeChoices({ mode, setMode }) {
  return (
    <div className="mode-grid" role="group" aria-label="Writing mode">
      {Object.entries(modes).map(([id, item]) => (
        <button key={id} className="mode" onClick={() => setMode(id)} aria-pressed={mode === id}>
          <span className="mode-title">
            <Icon name={id} />
            <span className="mode-name">
              {item.name}
              {item.requiresModel && <small className="model-required">Model required</small>}
            </span>
            <span className="selection">{mode === id && <Icon name="check" size={14} />}</span>
          </span>
          <span className="mode-description">{item.description}</span>
          <span className="example"><small>Input</small><span>{item.input}</span></span>
          <span className="example output"><small>Output</small><span>{item.output}</span></span>
        </button>
      ))}
    </div>
  )
}

export function WritingModes({ mode, setMode, rules, developer }) {
  return (
    <div className="page">
      <PageHeader title="Writing Modes" description="Choose your default style. The examples below are prewritten." />
      <ModeChoices mode={mode} setMode={setMode} />
      <FormattingPlayground mode={mode} rules={rules} developer={developer} />
    </div>
  )
}
