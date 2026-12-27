import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dialog, EmptyState, IconButton, PageHeader, Search } from '../../components/Controls.jsx'
import { Icon } from '../../components/Icon.jsx'
import { categories, searchWords, validateWord } from '../../../core/vocabulary.js'
import { DictionaryPlayground } from './DictionaryPlayground.jsx'

const errors = {
  invalid: 'Dictionary data is invalid. Keep a backup and restore a valid copy before reloading.',
  unsupported: 'This dictionary needs a newer version of VoxType.',
  changed: 'The dictionary changed elsewhere. Reload and review before saving.',
  unsafe: 'Storage is unsafe. Check for linked files or folders.',
  pending: 'Another save may be in progress. Retry later or follow the recovery guide.',
  duplicate: 'This phrase already exists.',
  full: 'The dictionary holds up to 1,000 entries. Remove a word first.',
  missing: 'This word no longer exists. Reload the dictionary.',
  payload: 'Check your phrase, replacement and category.',
}

function useDictionary() {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsReload, setNeedsReload] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef(false)

  async function run(operation, ...args) {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await window.voxtype.dictionary[operation](...args)
      if (!result.ok) {
        if (operation === 'list' || result.code === 'changed') setNeedsReload(true)
        setError(errors[result.code] ?? 'Storage unavailable. Changes were not saved.')
        return false
      }
      setEntries(result.entries)
      setNeedsReload(false)
      setNotice(operation === 'list' ? '' : 'Dictionary saved.')
      return true
    } catch {
      setNeedsReload(true)
      setError(operation === 'list' ? 'Could not load the dictionary.' : 'Could not confirm the save. Reload the dictionary to check.')
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  useEffect(() => { run('list') }, [])
  return { entries, error, busy, needsReload, notice, run, clearError: () => setError('') }
}

function EntryDialog({ dialog, store, close, recovery }) {
  const { word, type } = dialog
  const [draft, setDraft] = useState(() => ({
    phrase: word?.phrase ?? '', replacement: word?.replacement ?? '',
    category: word?.category ?? 'General', enabled: word?.enabled ?? true,
  }))
  const [dirty, setDirty] = useState(false)
  const phraseInput = useRef(null)
  useLayoutEffect(() => { phraseInput.current?.focus() }, [])
  const deleting = type === 'delete'
  const current = word && store.entries.find(item => item.id === word.id)
  const stale = word && (!current || current.updatedAt !== word.updatedAt)
  const issue = deleting ? '' : validateWord(store.entries, { ...draft, id: word?.id })
  const locked = store.busy || store.needsReload || stale || Boolean(issue)
  function cancel(event) {
    event.preventDefault()
    if (!store.busy) close()
  }
  const title = deleting ? 'Delete word?' : word ? 'Edit word' : 'Add word'

  function change(key, value) {
    setDirty(true)
    setDraft({ ...draft, [key]: value })
  }

  async function submit(event) {
    event.preventDefault()
    if (locked) return
    const fields = { ...draft, phrase: draft.phrase.trim(), replacement: draft.replacement.trim() }
    const saved = deleting ? await store.run('remove', word.id) :
      word ? await store.run('update', word.id, fields) : await store.run('add', fields)
    if (saved) close(true)
  }

  return (
    <Dialog title={title} onClose={cancel}>
      <form autoComplete="off" onSubmit={submit}>
        {deleting ? <p className="word-delete">Remove “{word.phrase}” → “{word.replacement}” from your dictionary?</p> :
          <fieldset disabled={store.busy} className="word-fields">
            <label>Spoken phrase
              <input ref={phraseInput} required placeholder="use effect" value={draft.phrase}
                onChange={event => change('phrase', event.target.value)} />
            </label>
            <label>Preferred replacement
              <input required placeholder="useEffect" value={draft.replacement}
                onChange={event => change('replacement', event.target.value)} />
            </label>
            <label>Category
              <select value={draft.category} onChange={event => change('category', event.target.value)}>
                {categories.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label className="shortcut-switch">
              <input type="checkbox" checked={draft.enabled} onChange={event => change('enabled', event.target.checked)} />
              Enable this entry
            </label>
            {dirty && issue && <p role="alert">{issue}</p>}
          </fieldset>}
        {recovery}
        {stale && <p role="alert">This entry changed or was removed. Cancel and open the latest version.</p>}
        <div className="actions">
          <button type="button" className="button" disabled={store.busy} onClick={cancel}>Cancel</button>
          <button className={'button ' + (deleting ? 'danger' : 'primary')} disabled={locked}>
            {store.busy ? 'Please wait…' : deleting ? 'Delete' : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function Dictionary() {
  const store = useDictionary()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [dialog, setDialog] = useState(null)
  const [limit, setLimit] = useState(50)
  const addButton = useRef(null)
  const trigger = useRef(null)
  const readOnly = store.busy || store.needsReload
  const matches = useMemo(() => searchWords(store.entries ?? [], search, category, status),
    [store.entries, search, category, status])

  function clearFilters() {
    setSearch('')
    setCategory('')
    setStatus('')
    setLimit(50)
  }
  function open(type, word) {
    if (readOnly) return
    trigger.current = document.activeElement
    store.clearError()
    setDialog({ type, word })
  }
  function close(saved) {
    if (saved && dialog.type === 'add') clearFilters()
    setDialog(null)
    requestAnimationFrame(() => {
      const target = trigger.current?.isConnected ? trigger.current : addButton.current
      target?.focus()
    })
  }
  const recovery = store.error && <div role="alert">
    <p>{store.error}</p>
    <button type="button" className="button" disabled={store.busy} onClick={() => store.run('list')}>Reload dictionary</button>
  </div>

  return (
    <div className="page">
      <PageHeader title="Dictionary" description="Save the spellings you prefer on this device.">
        <button ref={addButton} className="button primary" disabled={!store.entries || readOnly} onClick={() => open('add')}>
          <Icon name="plus" size={17} />Add word
        </button>
      </PageHeader>
      {!dialog && recovery}
      {!store.entries && !store.error && <p role="status">Loading dictionary…</p>}
      {store.entries && <>
        <div className="toolbar word-filters">
          <Search label="Search vocabulary" value={search} maxLength={500} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filter category" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map(name => <option key={name}>{name}</option>)}
          </select>
          <select aria-label="Filter status" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All entries</option>
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
        <p className="note" role="status">{matches.length} of {store.entries.length} entries · {store.needsReload ? 'Last loaded copy' : store.notice || 'Stored locally'}</p>
        <DictionaryPlayground entries={store.entries} />
        {!matches.length ? <EmptyState icon="dictionary" title={store.entries.length ? 'No matching words' : 'Your dictionary is empty'}>
          {store.entries.length ? <button className="button" onClick={clearFilters}>Clear filters</button> :
            <p>Add a phrase like “use effect” and choose “useEffect” as its spelling.</p>}
        </EmptyState> : <ul className="words">
          {matches.slice(0, limit).map(word => (
            <li key={word.id}>
              <div className="word-pair">
                <span>{word.phrase}</span><Icon name="arrow" size={16} /><strong>{word.replacement}</strong>
              </div>
              <small>{word.category}</small>
              <label className="shortcut-switch">
                <input type="checkbox" role="switch" aria-label={'Enable ' + word.phrase}
                  checked={word.enabled} disabled={readOnly}
                  onChange={event => store.run('setEnabled', word.id, event.target.checked)} />
                {word.enabled ? 'Enabled' : 'Disabled'}
              </label>
              <IconButton disabled={readOnly} label={'Edit ' + word.phrase} icon="modes" onClick={() => open('edit', word)} />
              <IconButton disabled={readOnly} label={'Delete ' + word.phrase} icon="trash" onClick={() => open('delete', word)} />
            </li>
          ))}
        </ul>}
        {matches.length > limit && <button className="button" onClick={() => setLimit(limit + 50)}>Show more</button>}
        {dialog && <EntryDialog dialog={dialog} store={store} close={close} recovery={recovery} />}
      </>}
    </div>
  )
}
