export const inputs = {
  auto: 'Automatic detection', english: 'English', hindi: 'Hindi', hinglish: 'Hinglish',
}
export const outputs = {
  preserve: 'Preserve original language', english: 'English', hindi: 'Hindi', 'roman-hinglish': 'Roman Hinglish',
}

export function LanguageFields({ language, update }) {
  return (
    <div className="languages">
      <label>Input language
        <select value={language.input} onChange={event => update('language', 'input', event.target.value)}>
          {Object.entries(inputs).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Output language
        <select value={language.output} onChange={event => update('language', 'output', event.target.value)}>
          {Object.entries(outputs).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
  )
}
