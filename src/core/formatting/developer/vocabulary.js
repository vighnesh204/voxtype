import { createMatcher } from '../../matcher.js'
import { substitute } from '../spans.js'

const terms = {
  'use state': 'useState',
  'use effect': 'useEffect',
  'use memo': 'useMemo',
  'use callback': 'useCallback',
  'use ref': 'useRef',
  'use context': 'useContext',
  'use reducer': 'useReducer',
  'react js': 'React.js',
  'react dom': 'React DOM',
  'react router dom': 'react-router-dom',
  'java script': 'JavaScript',
  'type script': 'TypeScript',
  json: 'JSON',
  'async await': 'async/await',
  'node js': 'Node.js',
  'express js': 'Express.js',
  'mongo db': 'MongoDB',
  mongoose: 'Mongoose',
  'rest api': 'REST API',
  'json web token': 'JWT',
  'git hub': 'GitHub',
  'vs code': 'VS Code',
  'next js': 'Next.js',
  'tailwind css': 'Tailwind CSS',
}

const properties = {
  'console dot log': 'console.log',
  'process dot env dot port': 'process.env.PORT',
  'request dot body': 'request.body',
  'request dot params': 'request.params',
  'response dot status': 'response.status',
  'validator dot is email': 'validator.isEmail',
  'object dot keys': 'Object.keys',
  'array dot is array': 'Array.isArray',
}

function compile(table) {
  return createMatcher(Object.entries(table).map(([phrase, replacement]) => ({ phrase, replacement, enabled: true })))
}

const technical = compile(terms)
const access = compile(properties)
const targets = new Set([...Object.values(terms), ...Object.values(properties)])

export function applyVocabulary(parts, options) {
  if (options.terminology) parts = substitute(parts, technical, targets, 'terminology')
  if (options.properties) parts = substitute(parts, access, targets, 'properties')
  return parts
}
