import test from 'node:test'
import assert from 'node:assert/strict'
import { createFormatter, formatText } from '../src/core/formatting/index.js'
import { developerDefaults } from '../src/core/formatting/config.js'
import { createDefaults } from '../desktop/preferences/defaults.cjs'
import { parsePreferences, validateUpdate } from '../desktop/preferences/schema.cjs'
import { createPreferencesService } from '../desktop/preferences/service.cjs'

const options = { mode: 'developer' }
const format = createFormatter()
const dev = input => format(input, options).formattedText
const entry = (phrase, replacement, enabled = true) => ({ phrase, replacement, enabled })

const examples = [
  ['camel case get user by id', 'getUserById'],
  ['pascal case user profile', 'UserProfile'],
  ['snake case user name', 'user_name'],
  ['kebab case user profile', 'user-profile'],
  ['constant case api base url', 'API_BASE_URL'],
  ['camel case validate signup data', 'validateSignupData'],
  ['pascal case authentication middleware', 'AuthenticationMiddleware'],
  ['snake case created at', 'created_at'],
  ['kebab case user profile settings', 'user-profile-settings'],
  ['constant case jwt secret', 'JWT_SECRET'],
  ['camel case API client 2 ID.', 'apiClient2Id.'],
  ['create a function called camel case get user by id end identifier and return the user',
    'create a function called getUserById and return the user'],
  ['use state', 'useState'], ['use effect', 'useEffect'], ['use memo', 'useMemo'],
  ['use callback', 'useCallback'], ['use ref', 'useRef'], ['use context', 'useContext'],
  ['use reducer', 'useReducer'], ['react js', 'React.js'], ['react dom', 'React DOM'],
  ['react router dom', 'react-router-dom'], ['java script', 'JavaScript'], ['type script', 'TypeScript'],
  ['json', 'JSON'], ['async await', 'async/await'], ['node js', 'Node.js'], ['express js', 'Express.js'],
  ['mongo db', 'MongoDB'], ['mongoose', 'Mongoose'], ['rest api', 'REST API'], ['json web token', 'JWT'],
  ['git hub', 'GitHub'], ['vs code', 'VS Code'], ['next js', 'Next.js'], ['tailwind css', 'Tailwind CSS'],
  ['console dot log', 'console.log'], ['process dot env dot port', 'process.env.PORT'],
  ['request dot body', 'request.body'], ['request dot params', 'request.params'],
  ['response dot status', 'response.status'], ['validator dot is email', 'validator.isEmail'],
  ['object dot keys', 'Object.keys'], ['array dot is array', 'Array.isArray'],
  ['api slash user slash profile', '/api/user/profile'],
  ['api slash auth slash login', '/api/auth/login'],
  ['api slash products slash details', '/api/products/details'],
  ['use api slash user end route and retry', 'use /api/user and retry'],
  ['http status two zero zero', 'HTTP 200'], ['http status two zero one', 'HTTP 201'],
  ['http status four zero zero', 'HTTP 400'], ['http status four zero one', 'HTTP 401'],
  ['http status four zero three', 'HTTP 403'], ['http status four zero four', 'HTTP 404'],
  ['http status five zero zero', 'HTTP 500'], ['http status 418', 'HTTP 418'],
  ['maine use effect mein dependency array update kiya hai', 'maine useEffect mein dependency array update kiya hai'],
  ['maine node js aur express js use karke rest api banayi hai', 'maine Node.js aur Express.js use karke REST API banayi hai'],
  ['the server returned http status four zero four', 'the server returned HTTP 404'],
  ['update process dot env dot port', 'update process.env.PORT'],
  ['नहीं deploy mat karna, USE   EFFECT और JSON WEB TOKEN', 'नहीं deploy mat karna, useEffect और JWT'],
]

for (const [input, expected] of examples) {
  test('Developer formats ' + input, () => {
    const result = format(input, options)
    assert.equal(result.formattedText, expected)
    assert.deepEqual(result.warnings, [])
    assert.equal(dev(expected), expected)
    assert.equal(result.originalText, input)
    assert.ok(result.changes.length)
  })
}

test('preserve ambiguous triggers and invalid identifiers', () => {
  for (const input of [
    'camel case', 'camel case end identifier', 'camel case 123 user', 'snake case userName',
    'camel case user_name', 'camel case user-name', 'camel case नाम', 'camel case class',
    'camel case get user and return the user', 'please camel case get user', 'snake case user 💬',
    'we discussed camel case today', 'camel case user 2.5', 'camel case no changes',
    'api slash', 'api slash user slash', 'api slash users and retry', 'api slash ../admin',
    'http status 099', 'http status 600', 'http status four zero', 'http status four zero four two',
    'four zero four', 'connect the dot please', 'unknown dot log', 'get user by id',
  ]) assert.equal(dev(input), input, input)
})

test('existing technical and sensitive text remains inert', () => {
  for (const input of [
    '`use effect`', '```js\nuse state\n```', 'console.log("use effect")', 'const json = useState()',
    'node app.js use effect', 'git commit -m "use state"', 'npm install react js',
    '/api/json', 'https://example.org/json', 'json@example.org', 'C:\\json\\use.js',
    'JSON_WEB_TOKEN process.env.PORT PORT_2 getUserById my-json json-loader',
    '₹15,000 2026-12-27 10:30 AM v1.2.3 127.0.0.1', 'do not deploy नहीं मत nahi never',
  ]) assert.equal(dev(input), input, input)
})

test('personal entries win, longest first, and their output remains atomic', () => {
  const apply = createFormatter([entry('use', 'custom'), entry('use effect', 'use state'),
    entry('json web token', 'MyTOKEN'), entry('console dot log', 'Log'), entry('mongo db', 'skip', false)])
  const result = apply('use effect, JSON web token, console dot log, mongo db', options)
  assert.equal(result.formattedText, 'use state, MyTOKEN, Log, MongoDB')
  assert.deepEqual(result.statistics.counts, { dictionary: 3, terminology: 1 })
  assert.equal(apply('use effect', { ...options, rules: { dictionary: false } }).formattedText, 'useEffect')
})

test('transformation spans preserve Unicode and highlight the exact new values', () => {
  const result = format('😀 use effect, camel case user id end identifier, http status 404', options)
  assert.deepEqual(result.changes.map(c => [c.type, result.originalText.slice(c.start, c.end),
    result.formattedText.slice(c.outputStart, c.outputEnd)]), [
    ['terminology', 'use effect', 'useEffect'], ['naming', 'camel case user id end identifier', 'userId'],
    ['status', 'http status 404', 'HTTP 404'],
  ])
})

test('developer controls are independent and reject invalid options', () => {
  for (const [key, input] of Object.entries({ terminology: 'use effect', naming: 'camel case user id',
    properties: 'console dot log', routes: 'api slash user', status: 'http status 200' })) {
    assert.equal(format(input, { ...options, developer: { [key]: false } }).formattedText, input)
  }
  for (const developer of [null, { routes: 1 }, { any: true }]) {
    assert.ok(format('use effect', { ...options, developer }).warnings.length)
  }
  assert.ok(format(null, options).warnings.length)
  assert.ok(format('a'.repeat(4001), options).warnings.length)
  assert.equal(formatText('use effect', options, null).formattedText, 'useEffect')
})

test('other modes never enable developer commands', () => {
  const input = 'camel case get user'
  assert.equal(format(input).formattedText, input)
  assert.equal(format(input, { mode: 'clean' }).formattedText, 'Camel case get user.')
  const professional = format(input, { mode: 'professional' })
  assert.equal(professional.formattedText, input)
  assert.match(professional.warnings[0], /model/)
})

test('multiple naming requests use punctuation boundaries without consuming prose', () => {
  assert.equal(dev('snake case user name, camel case get user.'), 'user_name, getUser.')
  assert.equal(dev('camel case user name looks good'), 'camel case user name looks good')
  assert.equal(dev('    node js'), '    node js')
})

test('protected spans and dictionary results block further matching in mixed text', () => {
  const apply = createFormatter([entry('service', 'console dot log'), entry('not', 'lost')])
  const input = 'do not change `use effect` or /api/json, service and use state'
  assert.equal(apply(input, options).formattedText, 'do not change `use effect` or /api/json, console dot log and useState')
})

test('legacy v4 settings migrate without writing and persist one switch on demand', async () => {
  const old = createDefaults()
  delete old.developer
  old.schemaVersion = 4
  old.formatting.dictionary = false
  old.language.input = 'hinglish'
  old.appearance.theme = 'dark'
  old.onboarding = { currentStep: 3, completed: true }
  old.shortcuts.enabled = true
  old.shortcuts.behavior = 'record'
  let file = JSON.stringify(old)
  const service = createPreferencesService({
    read: async () => file, save: async next => (file = JSON.stringify(next)),
  })
  const migrated = await service.get()
  assert.deepEqual(JSON.parse(file), old)
  assert.deepEqual(migrated, { ...old, schemaVersion: 5, developer: developerDefaults })
  await service.update({ section: 'developer', key: 'routes', value: false })
  assert.deepEqual(await service.get(), { ...migrated, developer: { ...developerDefaults, routes: false } })
  assert.throws(() => parsePreferences(JSON.stringify({ ...old, developer: developerDefaults })), { code: 'invalid' })
  assert.throws(() => validateUpdate({ section: 'developer', key: 'execute', value: true }), { code: 'payload' })
})
