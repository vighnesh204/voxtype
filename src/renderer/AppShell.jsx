import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Sidebar } from './components/Sidebar.jsx'
import { Home } from './features/home/Home.jsx'
import { History } from './features/history/History.jsx'
import { Dictionary } from './features/dictionary/Dictionary.jsx'
import { WritingModes } from './features/writing-modes/WritingModes.jsx'
import { Models } from './features/ai-models/Models.jsx'
import { Settings } from './features/settings/Settings.jsx'
import { Onboarding } from './features/onboarding/Onboarding.jsx'
import { usePreferences } from './preferences/usePreferences.js'
import { useShortcuts } from './features/shortcuts/useShortcuts.js'
import { useMicrophone } from './features/microphone/useMicrophone.js'
import { PreferenceNotice } from './preferences/PreferenceNotice.jsx'

export function AppShell() {
  const [page, setPage] = useState('home')
  const store = usePreferences()
  const shortcuts = useShortcuts()
  const mic = useMicrophone()
  const recording = mic.shortcut && ['requesting', 'capturing', 'finalizing'].includes(mic.status)
  const { preferences, update, temporary, error, busy, changeSetup } = store
  const [hidden, setHidden] = useState(document.hidden)
  const main = useRef(null)
  const section = ['privacy', 'shortcuts'].includes(page) ? 'settings' : page
  const inSetup = preferences && !temporary && !preferences.onboarding.completed
  const view = !preferences ? 'loading' : inSetup ? 'setup-' + preferences.onboarding.currentStep : page

  useEffect(() => {
    const updateVisibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  useLayoutEffect(() => {
    if (!main.current) return
    if (inSetup && page !== 'home') setPage('home')
    main.current.scrollTop = 0
    const target = ['privacy', 'shortcuts'].includes(view) ? '#' + view : 'h1'
    main.current.querySelector(target)?.focus({ preventScroll: target === 'h1' })
  }, [view, inSetup, page])

  if (!preferences) {
    if (!error) return null
    return (
      <div className="shell load-error">
        <PreferenceNotice store={store} />
      </div>
    )
  }

  const { theme, sidebarCollapsed } = preferences.appearance
  const { mode } = preferences.writing
  const setTheme = value => update('appearance', 'theme', value)
  const setMode = value => update('writing', 'mode', value)
  const setupDisabled = busy || temporary || Boolean(error)
  const restart = () => changeSetup('restart')

  function renderPage() {
    if (inSetup) {
      return <Onboarding store={store} setMode={setMode} recording={recording} />
    }
    switch (section) {
      case 'home': return <Home mode={mode} mic={mic} setMode={setMode} restart={restart} setupDisabled={setupDisabled}
        shortcuts={shortcuts} navigate={setPage} recording={recording} />
      case 'history': return <History navigate={setPage} />
      case 'dictionary': return <Dictionary />
      case 'modes': return <WritingModes mode={mode} setMode={setMode} rules={preferences.formatting} developer={preferences.developer} />
      case 'models': return <Models />
      case 'settings': return (
        <Settings store={store} navigate={setPage} setupDisabled={setupDisabled} shortcuts={shortcuts} mic={mic} />
      )
    }
  }

  return (
    <div className="shell" data-theme={theme} data-hidden={hidden || undefined}
      onKeyDown={event => {
        if (event.key === 'Escape' && shortcuts.previewId && !event.target.closest('dialog')) shortcuts.stop()
      }}>
      {theme !== 'system' && <meta name="theme-color" content={theme === 'dark' ? '#212121' : '#ffffff'} />}
      {!inSetup && <Sidebar page={section} navigate={setPage} theme={theme} setTheme={setTheme}
        collapsed={sidebarCollapsed} setCollapsed={value => update('appearance', 'sidebarCollapsed', value)} />}
      <div className="workspace">
        <PreferenceNotice store={store} />
        {recording && <div className="preference-notice">
          <strong role="status">{mic.status === 'capturing' ? 'Microphone active · Recording' :
            mic.status === 'finalizing' ? 'Checking audio' : 'Starting microphone…'}</strong>
          {mic.status === 'capturing' && <button className="button" onClick={mic.stop}>Stop</button>}
          <button className="button" onClick={mic.cancel}>Cancel</button>
        </div>}
        <main ref={main} id="content" key={view}>
          {renderPage()}
        </main>
      </div>
    </div>
  )
}
