import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { validateBuild } from '../scripts/validate-build.cjs'

const project = path.resolve(import.meta.dirname, '..')
const html = `<!doctype html><html><head>
  <script type="module" crossorigin src="./assets/app.js"></script>
  <link rel="stylesheet" crossorigin href="./assets/app.css">
</head><body><div id="root"></div></body></html>`

function fixture(t, overrides = {}) {
  const root = fs.mkdtempSync(path.join(project, '.voxtype-test-'))
  const directories = ['desktop', 'desktop/preferences', 'desktop/shortcuts', 'desktop/widget', 'src', 'src/core', 'dist', 'dist/assets', 'scripts']
  directories.push('desktop/transcription', 'src/core/transcription', 'src/core/audio')
  directories.push('desktop/dictionary')
  const files = {
    'desktop/dictionary/schema.cjs': '// schema',
    'desktop/dictionary/service.cjs': '// service',
    'desktop/dictionary/ipc.cjs': '// ipc',
    'src/core/vocabulary.js': '// vocabulary',
    'src/core/matcher.js': '// matcher',
    'desktop/transcription/engine.cjs': '// disabled adapter',
    'desktop/transcription/cli.cjs': '// private pipes',
    'desktop/transcription/runtime.cjs': '// resource verification',
    'desktop/transcription/dictation.cjs': '// session',
    'desktop/transcription/format-worker.cjs': '// formatting',
    'desktop/transcription/coordinator.cjs': '// coordinator',
    'desktop/transcription/ipc.cjs': '// read-only status',
    'desktop/transcription/validation.cjs': '// contracts',
    'src/core/transcription/catalog.js': '// planned models',
    'src/core/audio/analysis.js': '// audio limits',
    'dist/index.html': html,
    'dist/widget.html': html.replace('app.js', 'widget-local.js').replace('app.css', 'styles-local.css'),
    'dist/assets/widget-local.js': '// widget renderer',
    'dist/assets/styles-local.css': 'body { margin: 0; }',
    'desktop/widget-preload.cjs': '// dedicated preload',
    'desktop/widget/manager.cjs': '// widget manager',
    'desktop/widget/positioning.cjs': '// positioning',
    'dist/assets/app.js': 'throw new Error("Validation must never run the renderer"); new URL("capture.worklet-local.js",import.meta.url)',
    'dist/assets/capture.worklet-local.js': 'registerProcessor("voxtype-capture", Capture)',
    'desktop/microphone.cjs': '// microphone gate',
    'dist/assets/app.css': 'body { color: black; }',
    'desktop/main.cjs': '// main',
    'desktop/preload.cjs': '// preload',
    'desktop/config.cjs': '// static configuration',
    'desktop/launch.cjs': '// launcher',
    'desktop/shortcuts/manager.cjs': '// manager',
    'desktop/shortcuts/ipc.cjs': '// IPC',
    'src/core/shortcuts.js': '// configuration',
    'src/core/session.js': '// reducer',
    'src/core/preview.js': '// controller',
    'scripts/validate-build.cjs': fs.readFileSync(path.join(project, 'scripts/validate-build.cjs')),
  }
  for (const name of ['defaults', 'schema', 'storage', 'service', 'ipc']) {
    files['desktop/preferences/' + name + '.cjs'] = '// local module'
  }
  Object.assign(files, overrides)
  t.after(() => {
    for (const file of Object.keys(files)) {
      if (files[file] !== null) fs.unlinkSync(path.join(root, file))
    }
    for (const dir of directories.reverse()) fs.rmdirSync(path.join(root, dir))
    fs.rmdirSync(root)
  })
  for (const dir of directories) fs.mkdirSync(path.join(root, dir))
  for (const [name, content] of Object.entries(files)) {
    if (content !== null) fs.writeFileSync(path.join(root, name), content)
  }
  return root
}

function cli(root) {
  return spawnSync(process.execPath, [path.join(root, 'scripts/validate-build.cjs')], {
    cwd: project, encoding: 'utf8',
  })
}

test('valid relative assets pass without executing JS and the CLI resolves its own project', t => {
  const root = fixture(t, { 'dist/index.html': html.replace('./assets/app.css', 'assets/app.css') })
  assert.deepEqual(validateBuild(root), [])
  const result = cli(root)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /passed/)
})

test('missing index and desktop entries produce a failing CLI exit and useful diagnostics', t => {
  const missing = ['dist/index.html', 'desktop/main.cjs', 'desktop/preload.cjs', 'desktop/shortcuts/manager.cjs', 'src/core/preview.js']
  const root = fixture(t, Object.fromEntries(missing.map(name => [name, null])))
  const result = cli(root)
  assert.equal(result.status, 1)
  for (const name of missing) {
    assert.ok(result.stderr.includes(name))
  }
})

test('missing, unreferenced and invalid local worklet assets fail validation', t => {
  const root = fixture(t, { 'dist/assets/capture.worklet-local.js': null })
  assert.match(validateBuild(root).join('\n'), /local capture worklet/)
  const other = fixture(t, { 'dist/assets/app.js': 'new URL("https://example.invalid/capture.worklet-local.js",import.meta.url)' })
  assert.match(validateBuild(other).join('\n'), /local capture worklet/)
  const invalid = fixture(t, { 'dist/assets/capture.worklet-local.js': '// empty' })
  assert.match(validateBuild(invalid).join('\n'), /Missing capture processor/)
})

test('widget entry, preload and isolated local resources are required', t => {
  for (const file of ['dist/widget.html', 'desktop/widget-preload.cjs', 'dist/assets/widget-local.js']) {
    assert.ok(validateBuild(fixture(t, { [file]: null })).some(message => message.includes(file)))
  }
  const wrongEntry = html.replace('app.css', 'styles-local.css')
  assert.match(validateBuild(fixture(t, { 'dist/widget.html': wrongEntry })).join('\n'), /Widget: Unexpected renderer/)
  const external = wrongEntry.replace('./assets/app.js', 'https://example.invalid/widget-local.js')
  assert.match(validateBuild(fixture(t, { 'dist/widget.html': external })).join('\n'), /Widget: Invalid script/)
  const wrongPreload = wrongEntry.replace('app.js', 'widget-local.js')
    .replace('</head>', '<link rel="modulepreload" href="./assets/app.js"></head>')
  assert.match(validateBuild(fixture(t, { 'dist/widget.html': wrongPreload })).join('\n'), /Unexpected widget resource/)
})

test('missing and empty renderer assets fail independently', t => {
  const root = fixture(t, { 'dist/assets/app.js': null, 'dist/assets/app.css': '' })
  const errors = validateBuild(root).join('\n')
  assert.match(errors, /Missing dist\/assets\/app.js/)
  assert.match(errors, /Empty file at dist\/assets\/app.css/)
})

test('both a script and a stylesheet must be referenced even if present on disk', t => {
  const errors = validateBuild(fixture(t, { 'dist/index.html': '<html></html>' })).join('\n')
  assert.match(errors, /Missing .js reference/)
  assert.match(errors, /Missing .css reference/)
})

test('absolute, traversal and ambiguous URLs are rejected alongside valid assets', t => {
  const root = fixture(t)
  for (const ref of ['/assets/app.js', 'C:/assets/app.js', '\\\\host\\app.js', 'file:///app.js',
    '../app.js', './assets/../app.js', './assets/%2e%2e/app.js', './assets/app.js?x=1', 'data:text/javascript,x']) {
    fs.writeFileSync(path.join(root, 'dist/index.html'), html + '<script src="' + ref + '"></script>')
    assert.match(validateBuild(root).join('\n'), /Invalid script reference/, ref)
  }
})

test('external styles, scripts, base URLs, duplicate sources and inline scripts fail', t => {
  const root = fixture(t)
  for (const tag of [
    "<SCRIPT SRC = 'https://example.invalid/app.js'></SCRIPT>",
    '<script src=//example.invalid/a.js></script>',
    '<link HREF="https://example.invalid/a.css" REL="stylesheet">',
    '<link rel="preconnect" href="//example.invalid">',
    '<base href="https://example.invalid/">',
    '<script src="//example.invalid" src="./assets/app.js"></script>',
    '<script>alert(1)</script>',
  ]) {
    fs.writeFileSync(path.join(root, 'dist/index.html'), html + tag)
    assert.ok(validateBuild(root).length, tag)
  }
})

test('stylesheets cannot introduce resource URLs or imports', t => {
  const root = fixture(t)
  for (const css of ['@import "external.css";', 'body{background:url(//example.invalid/pic)}']) {
    fs.writeFileSync(path.join(root, 'dist/assets/app.css'), css)
    assert.match(validateBuild(root).join('\n'), /CSS resource/)
  }
})

test('private files, unreferenced assets and embedded secret markers fail without echoing contents', t => {
  const root = fixture(t, {
    'dist/.env.local': 'fixture',
    'dist/preferences.json': '{}',
    'dist/assets/app.js.map': '{}',
    'dist/assets/credentials.js': 'fixture',
    'dist/assets/app.js': 'const password = "placeholder-only"',
  })
  const errors = validateBuild(root).join('\n')
  for (const file of ['.env.local', 'preferences.json', 'app.js.map', 'credentials.js']) {
    assert.ok(errors.includes(file))
  }
  assert.match(errors, /Possible credentials/)
  assert.doesNotMatch(errors, /placeholder-only/)
  fs.writeFileSync(path.join(root, 'dist/assets/app.js'), 'const data = {"schemaVersion":1,"privacy":{"audioRetention":false}}')
  assert.match(validateBuild(root).join('\n'), /Possible credentials or preferences in dist\/assets\/app\.js/)
})

test('test-only engine markers in either renderer or desktop adapter fail build validation', t => {
  const root = fixture(t, {
    'dist/assets/app.js': 'VOXTYPE_TEST_ONLY_ENGINE',
    'dist/assets/widget-local.js': 'fakeSpeechEngine',
    'desktop/transcription/engine.cjs': "require('../../tests/fixtures/other.cjs')",
  })
  assert.equal(validateBuild(root).filter(message => message.includes('Test fixture reference')).length, 3)
})

test('linked assets and validation roots outside the fixture scope are refused', t => {
  const root = fixture(t)
  const link = path.join(root, 'dist/assets/app.css')
  fs.unlinkSync(link)
  fs.linkSync(path.join(root, 'dist/assets/app.js'), link)
  assert.match(validateBuild(root).join('\n'), /Unsafe link/)
  assert.throws(() => validateBuild(path.dirname(project)), /project-local fixture/)
})
