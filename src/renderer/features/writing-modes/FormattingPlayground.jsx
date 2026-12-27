import { useEffect, useMemo, useState } from 'react'
import { createFormatter, maxInput } from '../../../core/formatting/index.js'
import { ruleLabels } from '../../../core/formatting/config.js'
import { HighlightedText } from '../dictionary/DictionaryPlayground.jsx'

const samples = {
  English: 'um i am working on on a project , and and i enjoy it',
  Hinglish: 'maine sync pad mein mongo db use kiya hai deploy mat karna',
  Developer: 'use effect and getUserById\nnpm run build',
  Technical: 'please do not deploy v1.2.3 at 5 PM',
}

export function FormattingPlayground({ mode, rules }) {
  const [selected, select] = useState(mode)
  const [input, setInput] = useState('')
  const [original, setOriginal] = useState(null)
  const [result, setResult] = useState(null)
  const [entries, setEntries] = useState(undefined)
  const formatter = useMemo(() => createFormatter(entries), [entries])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const response = await window.voxtype.dictionary.list()
        if (active) setEntries(response.ok ? response.entries : null)
      } catch {
        if (active) setEntries(null)
      }
    }
    load()
    return () => { active = false }
  }, [])

  useEffect(() => {
    select(mode)
    setResult(null)
  }, [mode])

  function edit(text) {
    setInput(text)
    setResult(null)
  }

  function reset(text) {
    setOriginal(null)
    edit(text)
  }

  const unavailable = selected === 'professional'
  return (
    <section className="word-playground format-playground" aria-labelledby="try-formatting">
      <div className="toolbar">
        <h2 id="try-formatting">Try your formatting</h2>
        <select aria-label="Playground mode" value={selected} onChange={event => {
          select(event.target.value)
          setResult(null)
        }}>
          <option value="natural">Natural</option>
          <option value="clean">Clean</option>
          <option value="developer">Developer</option>
          <option value="professional">Professional · Model required</option>
        </select>
      </div>
      <p>Local rules only. Playground mode and text aren’t saved.</p>
      <div className="examples">
        <small>Samples</small>
        {Object.entries(samples).map(([name, text]) =>
          <button key={name} onClick={() => reset(text)}>{name}</button>)}
      </div>
      <label>Text to format
        <textarea value={input} maxLength={maxInput} rows={4} spellCheck={false}
          placeholder="Enter up to 4,000 characters" onChange={event => edit(event.target.value)} />
      </label>
      <div className="toolbar">
        <button className="button primary" disabled={unavailable || !input.trim() || (rules.dictionary && entries === undefined)}
          onClick={() => {
            setOriginal(input)
            setResult(formatter(input, { mode: selected, rules }))
          }}>Format text</button>
        <button className="button" disabled={!input && original === null} onClick={() => reset('')}>Clear</button>
        {original !== null && <button className="button" onClick={() => reset(original)}>Restore original</button>}
      </div>
      {unavailable && <p role="status">Professional rewriting requires a verified local model.</p>}
      {result && <>
        <div className="format-comparison">
          <div><strong>Original</strong>
            <HighlightedText text={result.originalText} changes={result.changes.filter(c => c.end > c.start)
              .map(c => ({ outputStart: c.start, outputEnd: c.end }))} />
          </div>
          <div><strong>Formatted</strong>
            <HighlightedText text={result.formattedText} changes={result.changes.filter(c => c.outputEnd > c.outputStart)} />
          </div>
        </div>
        <p role="status">{result.statistics.total} {result.statistics.total === 1 ? 'correction' : 'corrections'}</p>
        <small>{Object.entries(result.statistics.counts).map(([key, count]) => ruleLabels[key] + ' (' + count + ')').join(' · ')}</small>
        {result.warnings.map(message => <p role="alert" key={message}>{message}</p>)}
      </>}
    </section>
  )
}
