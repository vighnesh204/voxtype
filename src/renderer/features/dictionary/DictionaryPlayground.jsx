import { useMemo, useState } from 'react'
import { createMatcher } from '../../../core/matcher.js'

export function HighlightedText({ text, changes }) {
  let cursor = 0
  const nodes = []
  for (const { outputStart, outputEnd } of changes) {
    nodes.push(text.slice(cursor, outputStart))
    nodes.push(<mark key={outputStart}>{text.slice(outputStart, outputEnd)}</mark>)
    cursor = outputEnd
  }
  return <p className="word-output">{nodes}{text.slice(cursor)}</p>
}

function Sample({ entries }) {
  const [input, setInput] = useState('')
  const transform = useMemo(() => createMatcher(entries), [entries])
  const result = useMemo(() => transform(input), [input, transform])
  return <>
    <label>Original text
      <textarea rows={3} maxLength={2000} value={input} spellCheck={false}
        placeholder="Maine use effect ka issue sync pad mein fix kiya."
        onChange={event => setInput(event.target.value)} />
    </label>
    <div className="toolbar">
      <strong>Corrected text</strong>
      <span role="status">{result.changes.length} {result.changes.length === 1 ? 'replacement' : 'replacements'}</span>
      <button className="button" disabled={!input} onClick={() => setInput('')}>Clear</button>
    </div>
    <HighlightedText {...result} />
    <small>Uses all enabled entries. Sample text stays in memory.</small>
  </>
}

export function DictionaryPlayground({ entries }) {
  const [open, setOpen] = useState(false)
  return <details className="word-playground" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Test your dictionary</summary>
    {open && <Sample entries={entries} />}
  </details>
}
