import { initialSession, reduceSession } from './session.js'

export const previewTimeout = 30000
const repeatGap = 600

// The reducer's capture phase represents a visual preview here. No audio adapter.
export function createPreview(onChange, {
  now = () => performance.now(), schedule = setTimeout, clear = clearTimeout,
} = {}) {
  let state = initialSession
  let lastPress = -Infinity
  let timer

  function cancel(sessionId = state.sessionId) {
    const next = reduceSession(state, { type: 'cancel', sessionId })
    if (state === next) return
    clear(timer)
    state = next
    onChange()
  }

  function toggle() {
    const time = now()
    const gap = time - lastPress
    // Repeats extend the quiet period. Electron supplies no key-up event.
    lastPress = time
    if (gap < repeatGap) return
    if (state.status === 'listening') return cancel()
    if (state.status !== 'idle') return
    state = reduceSession(state, { type: 'start' })
    const { sessionId } = state
    timer = schedule(() => cancel(sessionId), previewTimeout)
    onChange()
  }

  return {
    toggle, cancel,
    get id() { return state.status === 'listening' ? state.sessionId : null },
  }
}
