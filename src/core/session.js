// Keep the last ID even while idle so a restart cannot reuse it.
export const initialSession = Object.freeze({ status: 'idle', sessionId: 0, text: '' })

function reset(sessionId) {
  return { ...initialSession, sessionId }
}

export function reduceSession(state = initialSession, action) {
  if (action.type === 'requestAudio') {
    if (!['idle', 'completed', 'cancelled', 'error'].includes(state.status)) return state
    return { ...reset(state.sessionId + 1), status: 'requesting' }
  }
  if (action.type === 'start') {
    if (state.status !== 'idle') return state
    return { status: 'listening', sessionId: state.sessionId + 1, text: '' }
  }

  if (state.status === 'idle' || action.sessionId !== state.sessionId) return state

  switch (action.type) {
    case 'capture':
      return state.status === 'requesting' ? { ...state, status: 'capturing' } : state
    case 'finalize':
      return state.status === 'capturing' ? { ...state, status: 'finalizing' } : state
    case 'finishAudio':
      if (!['requesting', 'capturing', 'finalizing'].includes(state.status)) return state
      if (action.outcome === 'completed' && state.status !== 'finalizing') return state
      return ['completed', 'cancelled', 'error'].includes(action.outcome)
        ? { ...state, status: action.outcome } : state
    case 'stop':
      return state.status === 'listening' ? { ...state, status: 'processing' } : state

    case 'result':
      if (state.status !== 'processing' || typeof action.text !== 'string') return state
      if (!action.text.trim()) return reset(state.sessionId)
      return { ...state, status: 'review', text: action.text }

    case 'cancel':
      return reset(state.sessionId)

    case 'dismiss':
      return state.status === 'review' ? reset(state.sessionId) : state

    default:
      return state
  }
}
