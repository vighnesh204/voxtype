import { createRoot } from 'react-dom/client'
import { AppShell } from './AppShell.jsx'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/voice.css'
import './styles/features.css'
import './styles/preferences.css'

createRoot(document.getElementById('root')).render(<AppShell />)
