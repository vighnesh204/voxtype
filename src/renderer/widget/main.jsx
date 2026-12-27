import { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { WidgetPill } from './WidgetPill.jsx'
import '../styles/tokens.css'
import './widget.css'

const api = window.voxtypeWidget

function WidgetApp() {
  const [state, update] = useState(null)
  useEffect(() => api.onStateChange(update), [])
  useLayoutEffect(() => {
    if (state) api.painted(state.id, state.revision)
  }, [state])
  useEffect(() => {
    if (!state) return
    function escape(event) {
      if (event.key === 'Escape') api.cancel(state.id)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [state?.id])

  if (!state) return null
  return <WidgetPill state={state} stop={() => api.stop(state.id)} cancel={() => api.cancel(state.id)} />
}

createRoot(document.getElementById('widget-root')).render(<WidgetApp />)
