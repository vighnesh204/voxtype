import { Fragment, useLayoutEffect, useId, useRef } from 'react'
import { shortcutLabel } from '../../core/shortcuts.js'
import { Icon } from './Icon.jsx'

export function IconButton({ icon, label, ...props }) {
  return (
    <button type="button" className="icon-button" title={label} aria-label={label} {...props}>
      <Icon name={icon} size={18} />
    </button>
  )
}

export function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={onClose}>
      <header className="dialog-header">
        <h2 id={id}>{title}</h2>
        <IconButton icon="close" label="Close dialog" onClick={onClose} />
      </header>
      {children}
    </dialog>
  )
}

export function PageHeader({ title, description, children }) {
  return (
    <header className="page-header">
      <div><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>
      {children}
    </header>
  )
}

export function EmptyState({ icon, title, children }) {
  return (
    <div className="empty">
      <span className="icon-tile"><Icon name={icon} size={26} /></span>
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export function Search({ label, ...props }) {
  return (
    <label className="search">
      <Icon name="search" size={17} />
      <input type="search" placeholder={label} aria-label={label} {...props} />
    </label>
  )
}

export function Shortcut({ activation }) {
  return <span className="shortcut">{shortcutLabel(activation).split(' + ').map((key, index) =>
    <Fragment key={key}>{index > 0 && ' + '}<kbd>{key}</kbd></Fragment>
  )}</span>
}
