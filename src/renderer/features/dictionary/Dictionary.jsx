import { useLayoutEffect, useRef, useState } from 'react'
import { Dialog, EmptyState, IconButton, PageHeader, Search } from '../../components/Controls.jsx'
import { Icon } from '../../components/Icon.jsx'
import { searchWords, validateWord } from './vocabulary.js'

const examples = [
  ['use effect', 'useEffect'],
  ['mongo db', 'MongoDB'],
  ['sync pad', 'SyncPad'],
]

function WordEditor({ word, words, onSave, onClose }) {
  const [draft, setDraft] = useState(word ?? { phrase: '', replacement: '', category: 'General' })
  const [error, setError] = useState('')
  const phraseInput = useRef(null)
  useLayoutEffect(() => {
    phraseInput.current.focus()
  }, [])

  function update(fields) {
    setDraft({ ...draft, ...fields })
    setError('')
  }

  function submit(event) {
    event.preventDefault()
    const message = validateWord(words, draft)
    if (message) {
      setError(message)
      return
    }
    onSave({
      ...draft,
      id: draft.id ?? crypto.randomUUID(),
      phrase: draft.phrase.trim(),
      replacement: draft.replacement.trim(),
    })
  }

  return (
    <Dialog title={word ? 'Edit word' : 'Add word'} onClose={onClose}>
      <form onSubmit={submit} autoComplete="off">
        <label>Spoken phrase
          <input ref={phraseInput} required maxLength={100} value={draft.phrase} placeholder="use effect"
            onChange={e => update({ phrase: e.target.value })} />
        </label>
        <label>Preferred replacement
          <input required maxLength={100} value={draft.replacement} placeholder="useEffect"
            onChange={e => update({ replacement: e.target.value })} />
        </label>
        <label>Category
          <select value={draft.category} onChange={e => update({ category: e.target.value })}>
            {['General', 'Technical', 'Names', 'Products'].map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        {!word && <div className="examples">
          <small>Try an example</small>
          {examples.map(([phrase, replacement]) => (
            <button type="button" key={phrase} onClick={() => update({ phrase, replacement })}>
              {phrase} → {replacement}
            </button>
          ))}
        </div>}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button className="button primary">{word ? 'Save changes' : 'Add word'}</button>
        </div>
      </form>
    </Dialog>
  )
}

export function Dictionary({ words, setWords }) {
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const addButton = useRef(null)
  const close = () => setDialog(null)
  const matches = searchWords(words, search)

  function save(word) {
    setWords(dialog.word ? words.map(item => item.id === word.id ? word : item) : [...words, word])
    setSearch('')
    close()
  }

  function remove() {
    setWords(words.filter(item => item.id !== dialog.word.id))
    close()
    // The delete trigger disappears along with the row.
    requestAnimationFrame(() => addButton.current?.focus())
  }

  return (
    <div className="page">
      <PageHeader title="Dictionary" description="Pair spoken phrases with the spelling you prefer.">
        <button ref={addButton} className="button primary" onClick={() => setDialog({ type: 'add' })}>
          <Icon name="plus" size={17} />Add word
        </button>
      </PageHeader>
      <Search label="Search vocabulary" value={search} onChange={e => setSearch(e.target.value)} />
      <p className="note">Temporary preview · Words are cleared when you reload or close VoxType.</p>
      {matches.length === 0 ? (
        <EmptyState icon="dictionary" title={words.length ? 'No matching words' : 'Your dictionary is empty'}>
          {words.length ? <button className="button" onClick={() => setSearch('')}>Clear search</button> :
            <p>Add a word to preview how “use effect” could become “useEffect”.</p>}
        </EmptyState>
      ) : (
        <ul className="words">
          {matches.map(word => (
            <li key={word.id}>
              <div className="word-pair">
                <span>{word.phrase}</span><Icon name="arrow" size={16} /><strong>{word.replacement}</strong>
              </div>
              <small>{word.category}</small>
              <IconButton label={'Edit ' + word.phrase} icon="modes" onClick={() => setDialog({ type: 'edit', word })} />
              <IconButton label={'Delete ' + word.phrase} icon="trash" onClick={() => setDialog({ type: 'delete', word })} />
            </li>
          ))}
        </ul>
      )}
      {dialog && (dialog.type === 'delete' ? (
        <Dialog title="Delete word?" onClose={close}>
          <p>Remove “{dialog.word.phrase}” → “{dialog.word.replacement}” from this temporary dictionary?</p>
          <div className="actions">
            <button className="button" onClick={close}>Cancel</button>
            <button className="button danger" onClick={remove}>Delete</button>
          </div>
        </Dialog>
      ) : <WordEditor word={dialog.word} words={words} onClose={close} onSave={save} />)}
    </div>
  )
}
