# VoxType

VoxType is an offline-first voice typing project for Windows. The current
**Development Alpha** supports resumable onboarding, local preferences,
an optional global shortcut, a microphone test and an independent recording
widget. Settings → About shows version and feature information.
AI Models lists the planned multilingual candidates. Model installation,
language conversion and live transcription are unavailable.

Windows packaging, installer generation and public deployment are deferred
until core voice typing works. See the [release guide](docs/RELEASE.md)
and [changelog](CHANGELOG.md).

## Run on Windows

Use Node.js 22.12 or newer with npm. Open Command Prompt in the project root.
For a fresh checkout, install the locked dependencies and run the app.

```bat
npm ci
npm test
npm run dev
```

PowerShell users can run the same commands with `npm.cmd` if Windows blocks
`npm.ps1`. No policy change is needed.

The install needs internet access for npm packages and the Electron runtime
unless cached. The postinstall step uses Electron's bundled installer so that
the desktop app can launch offline after setup. No account, model or microphone
permission is needed.

| Command | Behavior |
| --- | --- |
| `npm run dev` | Build once and launch the desktop app. Close and rerun after edits. |
| `npm run build` | Bundle the dashboard and widget into `dist/` with relative asset paths. |
| `npm start` | Open the existing build. Run the build first on a fresh checkout. |
| `npm test` | Run offline Node tests, including synthetic audio, fake media devices and shortcut adapters. |
| `node scripts/validate-build.cjs` | Check the current renderer output and Electron files without executing the bundles. |

## How it works

- `desktop/launch.cjs` starts the project-local Electron executable. It clears
  inherited Node-only mode for that child process.
- `desktop/main.cjs` owns both windows and permissions. It passes Electron's
  packaged state to `desktop/config.cjs`, reads the theme before creating the
  window and loads only the built HTML and local assets.
- `desktop/preload.cjs` exposes six operations under `window.voxtype.preferences`.
  They are `get`, `update`, `step`, `complete`, `restart` and `reset`. Main
  checks the sending window, main frame, exact local URL, argument shapes and
  256-byte payload limit. The sandboxed renderer receives no raw IPC or file API.
- `index.html` sets the content security policy. `src/renderer/main.jsx` mounts
  the React shell. The preferences hook loads the saved choices before showing
  setup or Home and keeps the controls synchronized across screens.
- `src/renderer/features/` contains the six screens and four-step onboarding.
  Shared controls and voice artwork live in `components/`. Theme colors,
  spacing and motion defaults live in `styles/tokens.css`.
- `src/core/metadata.js` reads the product name, description and version from
  the package manifest. `src/core/features.js` distinguishes working controls
  from previews and planned features. An implemented feature can still need
  a model or be unavailable at runtime. Dictation is currently unavailable.
- `src/core/session.js` is plain JavaScript, independent of React and Electron.
  Start creates a new ID. Stop moves listening to processing. A nonblank result
  opens review, while silence returns to idle. Dismiss clears review and cancel
  clears any active phase. All events after start must carry the matching ID.
  A shortcut preview borrows the session ID and cancellation transitions
  without connecting an audio source. The widget demo remains independent.

## Global shortcut and recording consent

Shortcuts are **off by default**. Go to **Home → Shortcut settings** or
**Settings → Keyboard shortcuts**. Choose **Ctrl + Shift + Space** (default),
**Ctrl + Alt + Space** or **Ctrl + Shift + F8**. Changing a disabled
shortcut only saves the choice. **Enable global shortcut** opts in to
system-wide activation while VoxType runs, including on later launches.
The switch shows the saved preference. **Active** confirms registration.

**Preview only** is the default, including for existing registered keys.
Press once to start a visual preview and again to stop. Home shows
**Shortcut preview active**, **Microphone off** and **Stop preview**.
Escape within VoxType also stops the preview when focus is in the app
shell outside a dialog. No global Escape binding is registered. A preview
expires after 30 seconds. Preview leaves the microphone off and stays in
the dashboard. Home → Widget preview uses sample values and a Demo label.

### Enable recording for this run

1. In **Settings → Microphone**, start a test, speak and press **Stop**.
   Wait for success. Silence, cancellation and errors cannot qualify a test.
2. Enable the global shortcut and check that it is active. Read the warning
   under **Keyboard shortcuts** and turn on **Start and stop voice recording**.
   When enabled, this shortcut can activate your microphone while you are
   using other applications. A visible recording widget will appear.
3. Press the shortcut to record with the last successfully tested input.
   Press again to stop, or use the widget controls. The default input follows
   the system default. Escape cancels while a VoxType window has focus.
4. Switch recording off to return to previews. Disabling the shortcut or
   resetting preferences also restores preview behavior and stops shortcut capture.

Only the behavior preference persists. After restarting, reloading, locking
or suspending, test again and choose **Enable recording for this run**.
Changing the registered key also requires fresh approval. Main requires
current OS microphone status to be granted. If permission is unknown or
denied, recording stays unavailable. A paused recording shortcut shows
setup guidance without requesting access. Nothing starts recording on launch.

If a combination is occupied, choose another. A failed first registration
leaves the switch off. If a previously saved key is unavailable on launch,
use **Retry registration**, change the combination or disable it. During a
change, the previous key remains usable until the replacement registers and
saves. A failed save releases the candidate and keeps the previous settings.
Check storage, then use **Reload saved settings**. If disabling cannot be
saved, quit VoxType to release the key and retry after fixing storage.
**Restore default shortcut** changes only the combination.

### How registration works

- `src/core/shortcuts.js` defines the only permitted Electron accelerators
  and the toggle configuration. There is no arbitrary keyboard capture.
- After Electron is ready, main injects `globalShortcut` into
  `desktop/shortcuts/manager.cjs`. The preferences service serializes
  registration and saves with reload and reset. Disable, successful reset,
  temporary use and quit cancel the preview and release owned bindings.
- `window.voxtype.shortcuts` offers `getStatus`, `enable`, `disable`,
  `update`, `behavior`, `stop`, `enterTemporary` and a removable `subscribe` callback.
  Main checks the sender, main frame and local URL, accepts only named
  operations and bounds inputs to one allowlisted string (32 bytes maximum)
  or a positive safe integer session ID where required. Status revisions
  prevent stale replies from overwriting newer events after a change.
- `src/core/preview.js` ignores repeated activations until a 600 ms quiet
  period. This mitigates auto-repeat. Electron provides no key-release
  signal here, so slow repeats can still look like separate presses.
  Recording uses the same quiet period. Push-to-talk remains deferred.

## Floating recording widget

- Main creates one hidden, frameless window on demand. The widget manager
  waits for its local React view to acknowledge the first state, calls
  `showInactive()` and checks visibility and ordinary always-on-top status
  before enabling capture. A healthy window can be reused. Closing the
  dashboard disposes the widget. There is no tray or background service.
- At activation, `desktop/widget/positioning.cjs` reads the pointer once.
  It centers a 320 × 64 DIP window near the bottom of that display's work
  area with up to 24 DIP of clearance. Electron supplies scaled coordinates,
  including negative origins. Display changes trigger repositioning with a
  primary-display fallback. Areas smaller than 240 × 64 DIP fail closed.
- `desktop/microphone.cjs` reserves one session ID and checks the dashboard
  frame, permission, preview exclusion and widget visibility. The dashboard
  shell owns the existing audio service across route changes. A manual test
  ends on leaving Settings, hiding or minimizing. An approved shortcut can
  continue minimized while the independent indicator is healthy.
- `widget.html` runs sandboxed with context isolation, Node disabled, a local
  CSP and its own in-memory session. It denies permissions, downloads,
  popups and navigation. Its preload can subscribe, acknowledge updates,
  stop or cancel the current session. Main checks the sending window, exact
  main frame and URL, argument count, phase and numeric identifiers.
  The widget has no preferences, registration, file, clipboard or media bridge.
- The widget receives session ID, revision, phase, elapsed time, normalized
  level and a limited result code. PCM stays with the dashboard worklet.
  Main accepts at most 20 level samples per second and keeps one unacknowledged
  snapshot. Teal bars reflect input energy. Reduced motion shows a percentage.
  REC and the timer remain visible through the ten-second warning.
- Stop releases the input before validation. Results such as **No audio
  detected.** or **Audio captured and discarded** appear for two seconds.
  Cancel discards immediately. The widget never shows a transcript.
- Load failure, hiding, a crash or loss of the widget blocks or interrupts
  capture. A 250 ms monitor checks visibility and detects stalled acknowledgments
  after 1.5 seconds. If the dashboard ignores cancellation for two seconds,
  main closes it to release resources. A lock or suspend event also interrupts
  capture. No session resumes automatically. Visibility checks cannot prove
  that a native surface is unobscured on every Windows desktop.

## Microphone test

Open **Settings → Microphone**. Choose **Refresh inputs** to list devices
without opening a stream. Labels or specific devices may be hidden before
access. Use **Default microphone** or select an available input. Selection
lasts for this app session. VoxType stores no device names, IDs or
microphone permissions in preferences.

**Start audio test** requests audio only. The dialog shows the microphone
state, elapsed time, a live meter and the existing voice orb. **Stop**
releases the input and checks the audio. **Cancel**, Escape in the dialog,
leaving Settings, hiding, minimizing or closing the window discard the test.
The warning appears at 80 seconds and capture stops by 90 seconds under
normal scheduling. The sample buffer has an independent hard limit.

### Permissions and privacy

- Launch, onboarding, navigation, selecting an input and shortcut previews
  never request a stream. Testing requires a trusted button click and
  recent activation in the focused, visible document.
- The dashboard bridge offers `begin`, `acquired`, `phase`, `level`, `end`
  and removable shortcut, stop and interrupt listeners.
  Main validates the sender, main frame, exact local URL
  and window state. It opens a 10-second audio-only permission window for
  each approved session. Acquisition, interruption or cancellation closes it early.
  Main denies video, mixed media, display capture and unrelated permissions.
  A preview and a microphone test exclude each other.
- If access fails, check the selected input and desktop microphone
  permission before retrying manually. The app never retries on its own.
  A device change ends the test conservatively, even if the changed device
  is unrelated. Refresh inputs and start a new test.
- A late stream is stopped immediately after cancellation. Pending requests
  block overlapping calls. Cleanup stops tracks, disconnects nodes, removes
  listeners, cancels timers and animation frames, closes the message port
  and dedicated AudioContext, and releases the audio buffer.

### Audio pipeline

The renderer requests `getUserMedia` with `video: false` and an exact device
ID for a specific choice. A MediaStream source feeds an analyser and a
local zero-output AudioWorklet. There is no connection to speakers.
The analyser supplies smoothed RMS levels at about 15 visual updates per
second. Reduced motion disables the level-driven orb movement.

The worklet uses its actual Web Audio sample rate. The browser can convert
the hardware rate before the worklet receives samples. The processor mixes
channels to mono and uses a streaming windowed-sinc low-pass filter with
integer phase accumulation for rate conversion. Its only recording buffer
holds up to 1,440,000 Float32 samples at 16 kHz (5,760,000 bytes, 90 seconds).
Filter coefficients and sample history have fixed bounds. Audio arrives in
small blocks with no growing message queue of PCM.

Stop validates the in-memory signal. Clips under 300 ms are too short.
Three 20 ms windows above the default 0.01 RMS threshold count as audible
energy. Background noise can pass and quiet speech can fail. Peak clipping
and invalid samples have separate feedback. This measures signal energy
only. The processor clears the buffer after validation and returns only
an outcome, sample count and clipping flag. Cancellation skips validation.
VoxType provides no playback, audio files, audio history, audio logs or
uploads. No model or recognizer is included.

## Offline speech recognition

**Sprint 01 — Download on hold. Real inference unavailable.** Home and AI
Models check readiness without launching a program. The initial CPU candidate
is whisper.cpp b5907 with multilingual Tiny Q5_1 and two threads. The approved
Windows file inventory is deliberately empty. Installing files by hand cannot
enable this build. See [resource evidence and approval gates](docs/WHISPER_SETUP.md).

The Home dictation path requires a ready engine and a separate explicit
user action. It accepts one validated clip, runs local recognition, applies
the saved dictionary and selected formatting mode once and returns original
and editable text. Clear or leave Home to discard the review. Retry records
a new clip. No history, automatic insertion, playback or transcript file.
Professional rewriting stays unavailable. Settings tests and existing shortcut
recordings still discard audio. Their consent does not authorize transcription.

Only synthetic tests have exercised the pipe protocol and review pipeline.
English and Hindi hints are planned. Automatic detection for Hinglish does
not guarantee accurate mixed-language recognition or Roman script.

The project-local `.voxtype-runtime/` directory is reserved and Git-ignored.
Placing files there cannot activate an engine. See the
[speech recognition design](docs/SPEECH_RECOGNITION.md) for the in-memory
handoff, resource verification requirements and future offline test plan.

## First launch and preferences

Welcome → Languages → Writing mode → Summary. Each selection and step change
is saved locally. Closing during setup resumes the last saved step. Only a
successful save after **Continue to VoxType** marks setup complete. Later
launches open Home. Onboarding points to the optional microphone test in
Settings. Speech models remain unavailable. Writing mode cards show static
examples. Try your formatting runs the local rules described below.

In Settings, **Run onboarding again** restarts the steps with your existing
choices. **Review setup** on Home does the same. **Reset preferences** requires
confirmation, restores the defaults below and reopens Welcome. It changes only
preferences. Saved dictionary entries survive restart, onboarding and preference reset.

### Development storage

The project-relative file is `.voxtype-data/preferences.json`. An absent file
uses defaults in memory until the first change. The path comes from the main
process module location, independent of the terminal's working directory.
The directory is ignored by Git. The Episode 09 review retained this adapter.
Packaged startup is blocked pending a separate writable per-user location
and migration tests. Existing data stays in place. SQLite is deferred.

```json
{
  "schemaVersion": 5,
  "developer": { "terminology": true, "naming": true, "properties": true, "routes": true, "status": true },
  "formatting": { "dictionary": true, "whitespace": true, "fillers": true, "repetition": true, "capitalization": true, "punctuation": true },
  "shortcuts": { "enabled": false, "activation": "Control+Shift+Space", "mode": "toggle", "behavior": "preview" },
  "onboarding": { "completed": false, "currentStep": 0 },
  "appearance": { "theme": "system", "sidebarCollapsed": false },
  "language": { "input": "auto", "output": "preserve" },
  "writing": { "mode": "natural" },
  "privacy": { "historyEnabled": false, "audioRetention": false }
}
```

`desktop/preferences/` separates defaults, validation, a replaceable JSON
adapter, serialized service operations and IPC. The adapter rejects linked
directories, junctions, linked files and unexpected file types. It limits
reads to 8 KiB. Each real change writes an exclusive sibling
`preferences.pending`, flushes it, checks the original snapshot and renames
the staging file into place. Valid version 1 files gain disabled shortcut
defaults in memory. Version 2 keeps its registration choice and gains
preview-only behavior. Versions 1–3 gain six formatting choices in memory.
Version 3 preserves its existing shortcut behavior. Versions 1–4 gain the five
Developer switches in memory. The next real preference change writes version 5.
Earlier builds may reject version 5. Back up before downgrading.
Invalid or future files are preserved. Runtime registration and preview
state are never written to disk.

**Privacy.** Preferences are plain text. Anyone with access to this project
directory can read or change them. Instances using the same checkout share
the file, including the saved opt-in. Keep the directory private and avoid
using another person's checkout or preferences.
The schema excludes audio, transcripts, credentials and dictionary entries.
History and audio retention are locked off. No account is required.

### Recovery

- If a save fails, the previous saved state remains authoritative. Retry after
  resolving the problem. Reload settings if another window changed the file.
- For invalid JSON, invalid values or a newer schema, the file is preserved.
  Close VoxType and keep a copy. Restore a compatible version or rename
  `preferences.json` within the data folder to start with defaults. A newer
  file may need a newer compatible app.
- If a pending save persists, first close **all** VoxType windows. Rename
  `preferences.pending` to a unique backup name inside the folder before
  restarting. VoxType never promotes interrupted data automatically.
- If the folder is unavailable or unsafe, check its access and ensure the
  directory and file are regular local entries. **Open temporarily** permits
  browsing and in-memory selections without completing or resetting setup.
  Temporary mode suspends shortcuts and blocks changes to their configuration.
  Reloading saved settings discards temporary choices.

## Personal dictionary

Open **Dictionary → Add word** and enter a spoken phrase and preferred spelling.
Assign General, Personal, Programming, Technology, Project, Company or Abbreviation.
Categories organize the list. Search checks phrases, replacements and categories.
Combine it with category and status filters. Disable an entry to exclude it from
matching while keeping it available to edit. Deletion requires confirmation.

**Test your dictionary** uses all enabled entries regardless of list filters.
It highlights changes and counts replacements. Sample text is limited to 2,000
UTF-16 units and stays in component memory until cleared, collapsed or unmounted.
No microphone, model, network or clipboard access is involved.

### Data and recovery

The main process owns the Git-ignored, plaintext `.voxtype-data/dictionary.json`.
Keep it private. Missing storage opens empty without seeding or writing anything.
Schema version 1 has two fields, `schemaVersion` and `entries`. Each entry contains
a generated UUIDv4 `id`, spoken `phrase` (1–150 Unicode code points),
`replacement` (1–500), `category`, boolean `enabled`, and UTC ISO timestamps
`createdAt` and `updatedAt`. The editor trims outer spaces. The service rejects
blank fields, controls, malformed Unicode, unknown fields and normalized duplicate
phrases, including disabled ones. Limits are 1,000 entries, 4 KiB per operation
request and 4 MiB per file.

Only the dashboard's trusted main frame can invoke list, add, update, remove
and setEnabled. IPC validates arguments and returns entries or safe error codes.
The main process serializes edits and validates a new snapshot before publishing it.
Shared preference storage code checks paths and file identity, refuses links,
exclusively creates `dictionary.pending`, flushes it, checks the previous file
against the loaded snapshot and renames the staged file into place. Preferences
use separate files. Only a confirmed save updates the displayed list.

- On a conflict, reload and compare the latest entry before retrying. An open
  draft remains available. If that entry changed, retain any needed text before
  cancelling and reopening it. Failed loads block writes.
- If a save is pending, wait for other instances. If the problem persists,
  close all instances and back up both dictionary files privately. Inspect the
  staged copy before moving it aside. Restore a known good regular file if
  necessary. Never replace a newer schema with an older one.
- Invalid JSON, duplicate records, unsafe paths and unsupported versions are
  preserved. Resolve the storage problem or restore a valid backup, then reload.
  For newer versions use a compatible app. Preference reset cannot repair this file.

### Matching and integration

`src/core/matcher.js` builds a Map trie when the playground opens and reuses
it until entries change. Shared prefixes avoid scanning the full dictionary at
each position. Grapheme segmentation keeps original UTF-16 offsets through
NFKC normalization. Words include Unicode letters, numbers, marks, connector
punctuation and joiners. Matching lowercases tokens, collapses whitespace runs
and treats punctuation literally. The leftmost longest enabled phrase wins.
Unmatched slices retain their spelling and whitespace. Output spelling is copied
once and never scanned again. There is no fuzzy matching, language-specific
stemming or automatic word segmentation for scripts without spaces.

For P normalized phrase characters, T normalized input characters, L maximum
normalized phrase length and R output length, expected index construction is
O(P) time and space. With average constant-time Map lookups, transformation
costs O(T × L + R) in the worst overlap case when long prefixes repeatedly
fail near the end. Short prefixes usually stop early. Total space is O(P + T + R).
The pure `createMatcher(entries)(input)` result contains `text` and `changes`
with entry IDs and half-open original and output ranges for safe text highlights.
The formatting playground reuses this index for manual text. Automatic
correction and project scanning remain pending. Episodes 13C and 14 are
deferred pending AI runtime compatibility and security verification.

### Manual dictionary checks

In a disposable checkout, add “react” → “React”, “react js” → “React.js”
and “mongo db” → “MongoDB”. Test “Maine react js aur mongo db use kiya hai.”
Expect “Maine React.js aur MongoDB use kiya hai.” with two highlights.
Disable the longer phrase and check the shorter fallback. Try a duplicate
with different spacing and case. Exercise filters, edit, Enter, Escape, focus
return, delete confirmation, Clear and both themes. Restart and repeat setup
to check persistence. With the app closed and a disposable backup, try malformed
JSON and a leftover pending file separately. Check recovery without overwriting
either file and restore the fixture afterward.

## Rule-based formatting

In **Writing Modes → Try your formatting**, choose a local sample or type text,
select a mode and press **Format text**. The playground compares original and
formatted text and highlights affected ranges. Removed text appears in the
original pane. Restore original returns to the last submitted input, including
after editing it. Clear discards the draft, comparison and restore point.
Leaving the screen unmounts the playground. Sample text stays in renderer
memory. The playground mode is temporary and starts from the saved writing mode.

**Settings → Formatting** stores six independent booleans through the existing
validated preferences bridge. All default on, subject to these restrictions.

| Mode | Active behavior |
| --- | --- |
| Natural (default) | Enabled dictionary and ordinary space cleanup only |
| Clean | All enabled rules |
| Developer | Enabled personal dictionary and selected Developer rules, preserving ordinary whitespace |
| Professional | Model required, original returned with a warning |

### API and processing order

`src/core/formatting/index.js` exports `formatText(input, options, entries)`
for a single call and `createFormatter(entries)` for repeated calls with a
dictionary snapshot. Entries follow the dictionary schema. Pass an empty array
for no vocabulary or null for unavailable storage. Options accept a lowercase
`mode` and partial boolean `rules` using the six keys in the preferences example.

```js
const format = createFormatter(entries)
const result = format('um i am working on on a project', {
  mode: 'clean', rules: { punctuation: true },
})
```

1. Check well-formed string input up to 4,000 UTF-16 units and validate options.
   Preserve empty and whitespace-only strings. Invalid options or invalid input
   return a warning and the original string, or an empty string for non-text.
2. Split lines while retaining their separators. Preserve recognized Markdown
   lists, fences, indented lines, commands and programming expressions. Mark
   inline code, quotes, URLs, email addresses, paths, identifiers, common
   abbreviations, numeric values, dates, times, amounts and negations as opaque.
3. Apply the Episode 15 Trie once to eligible runs. Its Unicode normalization
   already folds repeated spaces, so matching precedes visible space cleanup.
   Longest enabled matches win. Preserve dictionary output verbatim. Exact
   target spellings take priority over conflicting source phrases, so a chain
   like abc → xyz → final stops at xyz even on another call with xyz.
   Unavailable storage skips dictionary correction with a warning.
4. Trim eligible line edges and collapse ordinary space runs. Remove standalone
   um, uh, umm, uhh and erm before further text in eligible contexts. Drop
   adjacent accidental repeats only for the, and, is, on, to, i and we.
5. Capitalize safe initial ASCII letters and standalone English i and common
   contractions. Correct punctuation spacing and add a final period to eligible
   prose. Never guess questions or add semantic commas.
6. Assemble spans in source order, checking original coverage and protected
   values. Return the original with a warning on failure, loss of all letters
   and numbers or output exceeding 32,000 UTF-16 units.

Results contain `originalText`, `formattedText`, `mode`, `warnings`,
`statistics` (total and counts by rule) and `changes`. Each change has a
rule type and zero-based half-open UTF-16 ranges `start/end` and
`outputStart/outputEnd`. Insertions and deletions have one empty range.
React renders slices as text. No HTML evaluation or whole-document diff is used.

### Cost and limits

The playground builds one Trie per loaded snapshot and formats on demand.
For P dictionary characters, T normalized input length, L maximum normalized
phrase length and R intermediate plus final output length, indexing takes
expected O(P) time and space. Matching takes O(T × L + R) with expected
constant-time Map operations. Fixed rule passes are linear in the spans and
their text. Pattern recognition may rescan failed candidates, with quadratic
work possible on adversarial lines. Working space is O(P + T + R). Input
and vocabulary limits bound work. No hardware benchmark is implied.

These deterministic JavaScript rules cannot infer intent or parse every
language, shell or Markdown construct. Ambiguous text may be left unchanged.
Use code fences for unfamiliar commands. A new phrase exposed by cleanup or
a multiword replacement can match on a later independent call. Always format
from the original when comparing modes. There is no universal idempotency
guarantee. The gated speech pipeline passes one finalized transcript and a
session snapshot to this API. Live inference remains disabled pending approval
and verification. Professional AI rewriting
is unavailable.

### Manual formatting checks

In a disposable checkout, save “vox type” → “VoxType” and “react js” → “React.js”.
In Clean mode format “um i am working on vox type and and react js” and expect
“I am working on VoxType and React.js.” Compare highlights and counts. Edit
the input and restore it. Switch to Developer and check a command stays intact.
Check Professional is blocked. Disable filler removal, restart and verify the
setting persists while the sample disappears. Check keyboard access, narrow
layouts and both themes. Keep recording and global shortcuts off.

## Advanced Developer mode

Open **Writing Modes → Try your formatting → Developer**. Choose an example
or type a phrase, then press **Format text**. Expand **Developer commands**
for syntax. These are inert text transformations. No program, command, URL
or request is executed. No real environment variables are read.

**Settings → Developer formatting** independently controls technical vocabulary,
naming, property access, routes and HTTP status. All five default on in Developer
only. The personal dictionary switch remains under **Formatting**. For the core
API pass `{ mode: 'developer', developer: { routes: false } }` to disable routes,
for example. Partial options use the defaults above.

### Naming and boundaries

| Spoken input | Output |
| --- | --- |
| camel case get user by id | getUserById |
| pascal case user profile | UserProfile |
| snake case user name | user_name |
| kebab case user profile | user-profile |
| constant case api base url | API_BASE_URL |

Within prose close the request with **end identifier**, as in “create a function
called camel case get user by id end identifier and return the user”. A standalone
request at a line start or after recognized punctuation can end at punctuation
or line end. Implicit names accept up to five parts, explicit names up to eight.
Words use 1–32 ASCII letters. Acronyms become ordinary lowercase words before
style-specific casing. Later numeric parts allow 1–6 digits. Leading digits,
recognized existing identifiers, unsupported symbols, non-ASCII name parts,
common conversational connectors and selected reserved words cause conservative
fallback. Unicode surrounding prose stays intact. Kebab names are labels and
package-style spellings, unsuitable as JavaScript variable names.

### Precedence and vocabulary

1. The shared tokenizer isolates recognized code, quotes, file paths, addresses,
   routes, sensitive numbers and negations. The Developer branch recognizes
   spoken terms like “git hub” and “node js” before applying command exclusions.
2. `src/core/formatting/developer/parser.js` reads explicit naming, route and
   HTTP requests using bounded lookahead. Disabled or malformed requests stay
   verbatim. An ambiguous request can suppress later matches up to punctuation.
3. The enabled Episode 15 personal dictionary takes priority on the remaining
   text, including overlaps with longer built-ins. Each index uses the longest
   eligible phrase at the current position.
4. `developer/vocabulary.js` uses the same Trie implementation for 24 curated
   phrases, then eight property expressions. Examples include useState,
   useEffect, React DOM, react-router-dom, JavaScript, TypeScript, async/await,
   Node.js, Express.js, MongoDB, Mongoose, REST API, JWT, GitHub and VS Code.
   “json web token” wins over “json”. Property phrases use spoken “dot” and
   map only to console.log, process.env.PORT, request.body, request.params,
   response.status, validator.isEmail, Object.keys and Array.isArray.
5. All replacements are frozen for the current call and checked by the shared
   assembler. Original and formatted UTF-16 ranges drive React highlights.

Start a route with **api slash** and use **slash** between up to eight plain
ASCII word segments. “api slash auth slash login” becomes `/api/auth/login`.
Segments are lowercased and subject to the same conservative word exclusions.
Use **end route** before prose. Otherwise punctuation or line end is required.
Use **http status** followed by three spoken English digits or one three-digit
number from 100 through 599. “http status four zero four” becomes HTTP 404.
No status meaning or description is inferred.

### Cost, limitations and manual checks

The two fixed Tries compile once per module and the personal Trie once per
formatter snapshot. For P total vocabulary characters, T normalized input
length, L maximum normalized phrase length and R generated text, expected
indexing is O(P). Bounded trigger parsing is O(T). The constant number of
Trie passes costs O(T × L + R) under expected constant-time Map access, with
long shared prefixes causing repeated comparisons. Shared lexical patterns
can still cost O(T²) on adversarial input. Space is O(P + T + R). The existing
4,000-unit input and 32,000-unit final output limits apply.

This grammar cannot infer intent, validate arbitrary JavaScript or recognize
every command. Fence unusual code and use explicit terminators in sentences.
New independent calls may match earlier output, especially with custom mappings.
No AI inference or speech integration is active.

In a disposable checkout try each example, inspect highlights and counts,
and test “maine node js aur express js use karke rest api banayi hai”. Expect
“maine Node.js aur Express.js use karke REST API banayi hai”. Add a personal
override for “use effect” and check it wins. Disable routes, restart, verify
the saved switch and check Natural and Clean remain unchanged. Check keyboard
navigation, both themes, narrow layouts and Clear without activating shortcuts
or the microphone.

## Verification

Run these checks from the project root with dependencies already available.

```bat
npm test
npm run build
node scripts/validate-build.cjs
```

Sprint 01 passed 334/334 tests, including the previous 309 cases.
Vite transformed 65 modules. Static validation passed for both HTML entries,
their local JS, module preload and CSS
references, the worklet URL and processor, Electron entry files, unexpected output and common private-data
markers. A failure exits nonzero. See the [limits of static validation](docs/RELEASE.md#local-verification).
The build produces renderer files only. Live Windows checks remain pending.

Tests create isolated `.voxtype-test-*`
directories directly inside the project and clean up their own fixtures.
The IPC tests use controlled sender objects and run without a GUI. They do
not verify a live Electron bridge.

After installation and a build, disconnect from the network and run `npm start`.

1. On first launch, use Tab and Enter to get started. Select languages,
   close the app and relaunch. Confirm Languages resumes with those choices.
   Pick a mode, use Back and Continue, and confirm the summary and pending
   features. Finish and reopen to verify Home loads directly.
2. Open Widget preview. Choose each sample state, then close with Escape.
   Confirm focus returns and no microphone prompt appears.
3. Collapse and expand the sidebar. Visit History and follow Privacy settings.
   Try System, Light and Dark. Confirm sidebar and theme restoration after
   restart and check reduced motion if already enabled.
4. Select a writing mode and check Home and Settings reflect it. In AI Models
   check that the engine is unavailable, all three speech candidates are
   multilingual, Tiny is the initial CPU candidate and all four downloads are disabled.
   Verify that no transcript, file picker or permission prompt appears.
5. In Dictionary add “use effect” → “useEffect”, search for it, edit, cancel
   deletion and restart. Confirm the saved entry persists, then delete it.
6. Run onboarding again and confirm choices remain. Cancel a reset and check
   nothing changed. In a disposable checkout, confirm reset and check Welcome
   and the defaults return without removing unrelated data.
7. Repeat the layout check at 900 × 650, 1024 × 768, 1280 × 800, 1440 × 900 and
   1920 × 1080 where supported. Check keyboard focus, wrapping and scrolling.
8. In Settings → About, compare the version to `package.json`. Check the
   logo, Development Alpha badge, local or temporary storage status and
   unavailable dictation in both themes. Verify the live preferences bridge.

### Manual Windows shortcut checks

Automated tests use fake registrations and clocks. The following checks
require a user who chooses to enable the shortcut in a disposable checkout.

1. Verify the initial switch is off and selecting a key leaves it off.
   Check the explanatory text, Tab order and light and dark themes.
2. Enable it. Confirm Active and the selected combination on Home. Keep
   VoxType visible beside another app, focus that app and press the shortcut.
   Verify focus stays there, the visual changes and the microphone stays off.
3. Press again after a pause to stop. Try Stop preview, in-app Escape,
   rapid repeats, a held key and the 30-second timeout. Check sleep/resume.
4. Switch combinations and restore the default. Check the old key is
   released. If a combination is already busy, confirm the conflict leaves
   the previous key usable. Retry after it becomes free.
5. Restart with an enabled preference. Check registration or clear recovery
   if the saved key is now occupied. Reload the renderer during a preview
   and verify a single press still produces one transition.
6. Disable during a preview. Independently check confirmed reset and quit.
   Verify each releases the key and no preview remains. Check that temporary
   mode prevents registration and changes without overwriting saved choices.

### Manual Windows microphone checks

These checks require a willing user and an input device. Test offline with
disposable signals. Automated tests never launch Electron or open a device.

1. Launch and visit onboarding, Home and Settings. Check Windows shows no
   microphone use. Refresh inputs and confirm no capture begins.
2. Start a test explicitly. If permission is denied, verify useful guidance
   and no automatic retry. Check Cancel while permission is pending.
3. Test the default and a named input. Verify the meter, orb, timer and
   active text. Check keyboard navigation, both themes, reduced motion
   and absence of speaker monitoring.
4. Try a short sound, silence and normal input. Stop and check the result,
   microphone-off label and Windows microphone indicator. Verify no
   playback, transcript or stored audio.
5. Repeat with Cancel, Escape, minimize, close, input removal and a default
   device change. Confirm release and no automatic restart or device switch.
6. Check the 80-second warning and 90-second stop. Try the preview shortcut
   during a test and try starting during a preview. Neither should overlap.
   Restart VoxType and verify the microphone remains off.

### Manual Windows widget checks

These require a consenting tester on Windows. Use disposable preferences.

1. Try a version 2 enabled shortcut. Confirm it remains a silent preview.
   Relaunch with version 3 recording selected. Confirm setup guidance and
   no microphone prompt until a manual test and renewed approval.
2. Test denial, silence and successful input. Check keyboard access, visible
   focus, the REC label, live bars, timer, warning and both Stop and Cancel.
3. After opt-in, minimize VoxType and focus another app. Trigger recording.
   Verify focus stays there, the widget is visible above ordinary windows,
   the timer advances and the second press stops and discards audio.
4. Check 100%, 125%, 150%, 175% and 200% scaling, mixed monitors, negative
   origins, a moved taskbar and removal of the selected display.
5. Repeat with Escape inside VoxType, rapid presses, input removal, disable,
   reset, lock, sleep, interrupted widget and app exit. Check the OS mic
   indicator clears, no capture restarts and neither window remains on quit.

See [product requirements](PRD.md), [coding contract](PRD_PROMPT.md) and
[episode plan and progress](EPISODES.md).
