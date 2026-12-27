import { useState } from 'react'
import { Dialog, IconButton } from '../Controls.jsx'
import { Icon } from '../Icon.jsx'
import { VoiceVisualization } from './VoiceVisualization.jsx'
import { WidgetPill } from '../../widget/WidgetPill.jsx'
import '../../widget/widget.css'

const states = {
  idle: 'Idle',
  listening: 'Listening',
  processing: 'Processing',
  completed: 'Completed',
  cancelled: 'Cancelled',
  error: 'Error',
}

const heights = [4, 8, 12, 6, 14, 22, 16, 10, 8, 16, 20, 28, 16, 8, 4, 8, 14, 20, 12, 8, 14, 10, 6, 4]
const waveform = heights.map((h, i) => (
  <path key={i} d={`M${i * 5 + 2} ${16 - h / 2}v${h}`} />
))

export function FloatingWidgetPreview({ onClose }) {
  const [state, setState] = useState('idle')
  const processing = state === 'processing'

  return (
    <Dialog title="Widget preview" onClose={onClose}>
      <p>Visual demo only. The microphone stays off and the timer shows a sample duration.</p>
      <div className="widget-stage">
        <VoiceVisualization state={state} />
        {state === 'listening' ? <WidgetPill state={{ phase: 'preview', level: 0.55, seconds: 8 }}
          stop={() => setState('processing')} cancel={() => setState('cancelled')} /> :
        <div className="widget" data-state={state}>
          <IconButton icon="mic" label="Preview listening" onClick={() => setState('listening')} />
          <svg className="waveform" viewBox="0 0 120 32" aria-hidden="true">{waveform}</svg>
          <span>{state === 'idle' || state === 'cancelled' ? '00:00' : '00:08'}</span>
          <IconButton icon="close" label="Preview cancellation" onClick={() => setState('cancelled')} />
          <button className="finish" title="Preview completion" aria-label="Preview completion"
            onClick={() => setState('completed')}>
            {processing ? <span className="spinner" /> : <Icon name="check" size={18} />}
          </button>
        </div>}
      </div>
      <label className="state-picker">Preview state
        <select value={state} onChange={event => setState(event.target.value)}>
          {Object.entries(states).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      <span role="status" className="sr-only">{states[state]} preview</span>
    </Dialog>
  )
}
