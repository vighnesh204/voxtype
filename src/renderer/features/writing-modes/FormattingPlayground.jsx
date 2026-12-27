import { useEffect, useMemo, useState } from 'react'
import { createFormatter, maxInput } from '../../../core/formatting/index.js'
import { developerLabels, ruleLabels } from '../../../core/formatting/config.js'
import { HighlightedText } from '../dictionary/DictionaryPlayground.jsx'

const samples = {
  English: 'um i am working on on a project , and and i enjoy it',
  Hinglish: 'maine sync pad mein mongo db use kiya hai deploy mat karna',
  Developer: 'use effect and getUserById\nnpm run build',
  Technical: 'please do not deploy v1.2.3 at 5 PM',
}

const developerSamples = {
  camelCase: 'create a function called camel case get user by id end identifier and return the user',
  PascalCase: 'pascal case user profile',
  snake_case: 'snake case created at',
  'kebab-case': 'kebab case user profile settings',
  CONSTANT_CASE: 'constant case api base url',
  'React hooks': 'maine use effect mein dependency array update kiya hai',
  'MERN stack': 'maine node js aur express js use karke rest api banayi hai',
  'API route': 'check api slash user slash profile end route before release',
  'Property access': 'update process dot env dot port',
  'HTTP status': 'the server returned http status four zero four',
}

export function FormattingPlayground({ mode, rules, developer }) {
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
      {selected === 'developer' ? <>
        <label>Developer example
          <select value="" onChange={event => reset(event.target.value)}>
            <option value="" disabled>Choose a sample to replace the input</option>
            {Object.entries(developerSamples).map(([name, text]) => <option key={name} value={text}>{name}</option>)}
          </select>
        </label>
        <details className="developer-help">
          <summary>Developer commands</summary>
          <p>These instructions only format text. Nothing runs. Use “end identifier” or “end route” before continuing a sentence.</p>
          <ul>
            <li>camel case get user by id → getUserById</li>
            <li>use effect → useEffect</li>
            <li>console dot log → console.log</li>
            <li>api slash user → /api/user</li>
            <li>http status four zero four → HTTP 404</li>
          </ul>
        </details>
      </> : <div className="examples">
        <small>Samples</small>
        {Object.entries(samples).map(([name, text]) =>
          <button key={name} onClick={() => reset(text)}>{name}</button>)}
      </div>}
      <label>Text to format
        <textarea value={input} maxLength={maxInput} rows={4} spellCheck={false}
          placeholder="Enter up to 4,000 characters" onChange={event => edit(event.target.value)} />
      </label>
      <div className="toolbar">
        <button className="button primary" disabled={unavailable || !input.trim() || (rules.dictionary && entries === undefined)}
          onClick={() => {
            setOriginal(input)
            setResult(formatter(input, { mode: selected, rules, developer }))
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
        <small>{Object.entries(result.statistics.counts).map(([key, count]) => (ruleLabels[key] ?? developerLabels[key]) + ' (' + count + ')').join(' · ')}</small>
        {result.warnings.map(message => <p role="alert" key={message}>{message}</p>)}
      </>}
    </section>
  )
}
