const fs = require('node:fs')
const path = require('node:path')

const project = path.resolve(__dirname, '..')
const desktopFiles = [
  'main.cjs', 'launch.cjs', 'preload.cjs', 'config.cjs', 'microphone.cjs', 'widget-preload.cjs',
  'preferences/defaults.cjs', 'preferences/schema.cjs', 'preferences/service.cjs',
  'preferences/storage.cjs', 'preferences/ipc.cjs',
]

// Accept only the static shell Vite currently emits. Do not turn arbitrary URLs
// from the HTML into filesystem paths.
function parseAssets(html, errors, widget = false) {
  const assets = new Set()
  let hasEntry = false
  const markup = html.replace(/<!--[\s\S]*?-->/g, '')
  for (const [, name, raw] of markup.matchAll(/<([a-z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const element = name.toLowerCase()
    if (!['html', 'head', 'meta', 'title', 'body', 'div', 'link', 'script'].includes(element)) {
      errors.push('Unexpected <' + element + '> in dist/index.html. Review the renderer shell.')
      continue
    }
    const attrs = new Map()
    const attribute = /\s+([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/gy
    let offset = 0
    let match
    while ((match = attribute.exec(raw))) {
      const key = match[1].toLowerCase()
      if (attrs.has(key) || key.startsWith('on') || key === 'style') {
        errors.push('Unexpected or duplicate attribute on <' + element + '> in dist/index.html.')
      }
      attrs.set(key, match[2] ?? match[3] ?? match[4] ?? '')
      offset = attribute.lastIndex
    }
    if (!/^\s*\/?\s*$/.test(raw.slice(offset))) {
      errors.push('Malformed attributes on <' + element + '> in dist/index.html.')
    }
    if (element !== 'link' && element !== 'script') {
      if (attrs.has('src') || attrs.has('href') || attrs.get('http-equiv')?.toLowerCase() === 'refresh') {
        errors.push('Unexpected resource or redirect in dist/index.html.')
      }
      continue
    }

    const script = element === 'script'
    const preload = !script && attrs.get('rel')?.toLowerCase() === 'modulepreload'
    if (!script && !preload && attrs.get('rel')?.toLowerCase() !== 'stylesheet') {
      errors.push('Only local stylesheet links are supported in dist/index.html.')
      continue
    }
    const ref = attrs.get(script ? 'src' : 'href')
    const extension = script || preload ? '.js' : '.css'
    if (!ref || !/^(?:\.\/)?assets\/[\w-][\w.-]*$/.test(ref) || !ref.endsWith(extension)) {
      errors.push('Invalid ' + (script ? 'script' : 'stylesheet') + ' reference. Use ./assets/<name>' + extension + ' in dist/index.html.')
      continue
    }
    const assetName = ref.slice(ref.lastIndexOf('/') + 1)
    if (widget && !script && !(preload ? /^shared-[\w-]+\.js$/ : /^styles-[\w-]+\.css$/).test(assetName)) {
      errors.push('Unexpected widget resource. Check the widget session allowlist.')
    }
    if (script) {
      if (hasEntry || (widget ? !/^widget-[\w-]+\.js$/.test(assetName) : assetName.startsWith('widget-'))) {
        errors.push('Unexpected renderer entry script.')
      }
      hasEntry = true
    }
    assets.add(assetName)
  }
  for (const extension of ['.js', '.css']) {
    if (![...assets].some(file => file.endsWith(extension))) {
      errors.push('Missing ' + extension + ' reference in dist/index.html. Rebuild with npm run build.')
    }
  }
  if (!hasEntry) errors.push('Missing renderer entry script.')
  return assets
}

function checkContents(file, text, errors) {
  if (/VOXTYPE_TEST_ONLY_ENGINE|fakeSpeechEngine|tests[\\/]fixtures[\\/]/i.test(text)) {
    errors.push('Test fixture reference in ' + file + '. Exclude test engines from production.')
  }
  // Heuristics for accidental inclusion. Never echo matching contents.
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(text) ||
      /["']?(?:api[_-]?key|password|client[_-]?secret|access[_-]?token)["']?\s*[:=]\s*["'][^"']+["']/i.test(text) ||
      (/"schemaVersion"\s*:/.test(text) && /"audioRetention"\s*:/.test(text))) {
    errors.push('Possible credentials or preferences in ' + file + '. Remove private data and rebuild.')
  }
  if (file.endsWith('.css') && /@import\b|url\s*\(/i.test(text)) {
    errors.push('Unexpected CSS resource in ' + file + '. Review imports and URLs.')
  }
}

function validateBuild(root = project) {
  const errors = []
  // An alternate root is for isolated test fixtures only.
  if (root !== project && (path.dirname(root) !== project || !/^\.voxtype-test-[\w-]+$/.test(path.basename(root)))) {
    throw new Error('Build validation requires a project-local fixture.')
  }

  function inspect(relative, directory = false) {
    const target = path.join(root, relative)
    const stat = fs.lstatSync(target, { throwIfNoEntry: false })
    if (!stat) {
      errors.push('Missing ' + relative + '. ' + (relative.startsWith('dist') ? 'Run npm run build.' : 'Restore the required project file.'))
      return false
    }
    if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) ||
        path.relative(target, fs.realpathSync(target)) !== '') {
      errors.push('Unsafe link or wrong file type at ' + relative + '. Use regular project files.')
      return false
    }
    if (!directory && !stat.size) {
      errors.push('Empty file at ' + relative + '. Restore or rebuild it.')
      return false
    }
    return true
  }

  if (!inspect('.', true)) return errors
  if (inspect('desktop', true)) {
    const preferences = inspect('desktop/preferences', true)
    for (const file of desktopFiles) {
      if (preferences || !file.includes('/')) inspect('desktop/' + file)
    }
    if (inspect('desktop/shortcuts', true)) {
      inspect('desktop/shortcuts/manager.cjs')
      inspect('desktop/shortcuts/ipc.cjs')
    }
    if (inspect('desktop/widget', true)) {
      inspect('desktop/widget/manager.cjs')
      inspect('desktop/widget/positioning.cjs')
    }
    if (inspect('desktop/dictionary', true)) {
      for (const file of ['schema', 'service', 'ipc']) inspect('desktop/dictionary/' + file + '.cjs')
    }
    if (inspect('desktop/transcription', true)) {
      for (const file of ['engine', 'coordinator', 'validation', 'ipc', 'cli', 'runtime', 'dictation', 'format-worker']) {
        const relative = 'desktop/transcription/' + file + '.cjs'
        if (inspect(relative)) checkContents(relative, fs.readFileSync(path.join(root, relative), 'utf8'), errors)
      }
    }
  }
  if (inspect('src', true) && inspect('src/core', true)) {
    for (const file of ['shortcuts.js', 'session.js', 'preview.js', 'vocabulary.js', 'matcher.js']) inspect('src/core/' + file)
    if (inspect('src/core/transcription', true)) inspect('src/core/transcription/catalog.js')
    if (inspect('src/core/audio', true)) inspect('src/core/audio/analysis.js')
  }
  if (!inspect('dist', true)) return errors
  for (const file of fs.readdirSync(path.join(root, 'dist'))) {
    if (!['index.html', 'widget.html', 'assets'].includes(file)) {
      errors.push('Unexpected entry dist/' + file + '. Remove development or private data from the output.')
    }
  }
  if (!inspect('dist/index.html')) return errors
  const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8')
  checkContents('dist/index.html', html, errors)
  const references = parseAssets(html, errors)
  if (inspect('dist/widget.html')) {
    const widget = fs.readFileSync(path.join(root, 'dist/widget.html'), 'utf8')
    checkContents('dist/widget.html', widget, errors)
    const problems = []
    for (const file of parseAssets(widget, problems, true)) references.add(file)
    for (const problem of problems) errors.push('Widget: ' + problem.replaceAll('index.html', 'widget.html'))
  }
  if (!inspect('dist/assets', true)) return errors

  // Vite emits the worklet as a sibling URL in renderer JS, never an HTML script.
  const workletReferences = new Set()
  const worklets = new Set()
  for (const file of fs.readdirSync(path.join(root, 'dist/assets'))) {
    const relative = 'dist/assets/' + file
    if (/^capture\.worklet-[\w-]+\.js$/.test(file)) {
      if (!inspect(relative)) continue
      const source = fs.readFileSync(path.join(root, relative), 'utf8')
      checkContents(relative, source, errors)
      if (!/registerProcessor\(\s*["'`]voxtype-capture["'`]/.test(source)) {
        errors.push('Missing capture processor in ' + relative + '.')
      }
      worklets.add(file)
      continue
    }
    if (!references.delete(file) || /(?:^|[._-])(?:preferences|credentials?|secrets?|tokens?|private|env)(?:[._-]|$)/i.test(file)) {
      errors.push('Unexpected asset ' + relative + '. Check for unreferenced files or private data.')
      continue
    }
    if (inspect(relative)) {
      const source = fs.readFileSync(path.join(root, relative), 'utf8')
      checkContents(relative, source, errors)
      if (file.endsWith('.js')) {
        const pattern = /new URL\(\s*(['"`])(capture\.worklet-[\w-]+\.js)\1,\s*import\.meta\.url\)/g
        for (const match of source.matchAll(pattern)) workletReferences.add(match[2])
      }
    }
  }
  if (worklets.size !== 1 || workletReferences.size !== 1 || !worklets.has([...workletReferences][0])) {
    errors.push('Expected one local capture worklet referenced by renderer JS. Run npm run build.')
  }
  for (const file of references) errors.push('Missing dist/assets/' + file + '. Run npm run build.')
  return errors
}

if (require.main === module) {
  try {
    const errors = validateBuild()
    if (errors.length) {
      for (const error of errors) console.error('- ' + error)
      process.exitCode = 1
    } else {
      console.log('Build validation passed. Local renderer assets and Electron entry files checked.')
    }
  } catch (error) {
    console.error('Build validation failed. Check file access and rebuild. Code ' + (error.code ?? 'unknown'))
    process.exitCode = 1
  }
}

module.exports = { validateBuild }
