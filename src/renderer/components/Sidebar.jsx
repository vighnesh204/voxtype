import { BrandMark, Icon } from './Icon.jsx'
import { IconButton } from './Controls.jsx'

const pages = {
  home: 'Home',
  history: 'History',
  dictionary: 'Dictionary',
  modes: 'Writing Modes',
  models: 'AI Models',
  settings: 'Settings',
}

export const themes = ['system', 'light', 'dark']

export function Sidebar({ page, navigate, theme, setTheme, collapsed, setCollapsed }) {
  const next = themes[(themes.indexOf(theme) + 1) % themes.length]

  function navigationItem(id) {
    return (
      <button key={id} className="nav-item" onClick={() => navigate(id)}
        aria-label={pages[id]} aria-current={page === id ? 'page' : undefined}>
        <Icon name={id} /><span>{pages[id]}</span>
      </button>
    )
  }

  return (
    <aside className={collapsed ? 'rail' : ''}>
      <div className="brand">
        <BrandMark /><span>VoxType</span>
        <IconButton icon="panel" label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} />
      </div>
      <nav aria-label="Main">
        {Object.keys(pages).filter(id => id !== 'settings').map(navigationItem)}
      </nav>
      <div className="sidebar-bottom">
        {navigationItem('settings')}
        <button className="nav-item" title={collapsed ? undefined : 'Switch to ' + next + ' theme'}
          aria-label={'Appearance · ' + theme + ' → ' + next} onClick={() => setTheme(next)}>
          <Icon name={theme} /><span>Appearance</span><span className="theme-name">{theme}</span>
        </button>
        <div className="device" title="Local device">
          <Icon name="device" size={18} /><span>Local device</span>
        </div>
      </div>
    </aside>
  )
}
