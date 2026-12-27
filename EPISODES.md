# VoxType • Build guide for VS Code

**Episodes 05–40 · Windows first · 26 December 2026**  
01 established the voice keyboard concept. 02 selected offline processing, Hinglish and technical vocabulary. 03 fixed the MVP. 04 produced PRD.md and PRD_PROMPT.md. Keep all three files at the project root. This guide is the single planning and progress document.

## 05 · Architecture baseline

Use one npm repository with desktop and shared core modules. Introduce workspaces only if independent packages become useful. React renders views. Electron main owns permissions, lifecycle and Windows integration. Preload exposes allowlisted actions. A pure JavaScript session controller owns transitions. Plan workers for native inference. Versioned JSON stores development preferences. Defer SQLite for approved mappings and opt-in history. No Express listener, MongoDB service, cloud key or login is needed.

| Boundary | Contract |
|---|---|
| UI → main | Namespaced calls with validated payloads, sender and session ID. No generic execute or path access. |
| Capture → speech | Bounded PCM buffer. Stop on cancel, disconnect or timeout. Pass bytes to a local worker. |
| Speech → rules | Recognized text, language and session ID. Protect identifiers and numeric values before optional rewriting. |
| Rules → review | Original, candidate and warnings. Invalid or stale output cannot reach insertion. |
| Review → destination | Recheck the original control. Insert once or offer manual recovery. Never send. |

Start with npm, Electron, React, React DOM and Vite. Use plain CSS and Node tests initially. Add SQLite, packaging and native adapters when their episodes require them. Choose compatible maintained releases and commit a lockfile after review. Avoid global installers. Keep native binaries outside the renderer and check licenses before redistribution.

**Open experiments.** Confirm Windows key release and control detection before promising universal insertion. Measure Tiny/Base/Small and a quantized Qwen candidate on real hardware. If a local model fails quality or memory targets, disable that transformation and retain basic dictation. Never substitute a hosted provider.

## 06 · First prompt to paste into VS Code Codex

```text
Start VoxType Episode 06 in the currently open folder. Read PRD.md, PRD_PROMPT.md section B and EPISODES.md. Use the Episode 05 baseline. Implement the repository foundation now, then stop before Episode 07.

Inspect the folder including hidden files, Git root, node -v and npm -v. Preserve existing files. If this folder belongs to a different project, stop before modifying it. Initialize Git only if no Git worktree contains it. Use npm and JavaScript. If tools are missing, give precise Windows instructions without installing global software. Use compatible maintained Electron, React, React DOM and Vite packages. Verify installed versions. Generate package-lock.json, .gitignore, README.md, desktop/main.cjs, src/renderer, src/core and tests. Keep all three planning files.

Create a local desktop window titled VoxType. Show an accessible “Welcome to VoxType” view, “Microphone off”, “No model installed” and a working “Explore setup” button that opens a three-step setup preview with Back. Do not simulate recording or claim AI is ready. Bundle Vite assets with relative paths. Load only the built local HTML. Use npm run dev to build and launch Electron, npm run build for renderer build, npm start for the built app and npm test for node --test. No development server is needed. Disable renderer Node integration, enable sandbox and context isolation, deny permissions, navigation and new windows. Avoid preload until needed.

Build a pure JS session reducer with idle, listening, processing and review states. Support start, stop, result, cancel and dismiss. Reject stale results after cancel or restart using unique session IDs. Test legal transitions, double start, silence, stale replies and cancellation. Keep it separate from the setup preview.

Run tests and build. Launch if a local desktop is available. Verify the built HTML references local assets. Record actual outcomes in the progress section, including any unverified GUI checks. No model downloads, mic access, remote repository, CI billing, publishing, credentials or payments. Explain how to run on Windows and suggest a commit without committing.
```

**Manual check.** In the VS Code terminal run `npm test`, then `npm run dev`. Open the setup preview, return Home and close the window. No mic prompt should appear. If dependencies failed, keep the error and fix the first failing step before moving on.

## Working through the remaining episodes

Paste this reusable instruction after changing NN to the next episode number. Use 07 after the initial build. Each row supplies the change and its proof. Keep edits in this repository. For troubleshooting, give Codex the failing command and sanitized output.

```text
Implement VoxType Episode NN only. Read PRD.md, PRD_PROMPT.md section B and the matching EPISODES.md row. Check the previous milestone, preserve existing work and implement the smallest complete feature. Add failure tests as well as a happy path. Run tests and build. Update the progress log in EPISODES.md with evidence, unresolved Windows checks and next action. Follow section B for the final report. Do not publish, pay, sign up, push or start the next episode.
```

| EP | Deliverable | Work order | Exit check |
|---|---|---|---|
| 05 | Architecture | Map the process boundaries below to modules and write a decision record in this document. Trace cancellation and device loss. | No renderer has raw OS access. Explain why no server is needed. |
| 06 | Repository | Run the first build prompt below. | Tests and build pass. Local window opens offline. |
| 07 | Design | Create a sidebar, Home, Dictionary, History, Models and Settings views. Use a warm ivory canvas, ink text, teal accents and accessible focus rings. Add a clearly labeled widget preview. | Keyboard navigation works at 900×650 and reduced motion disables animation. |
| 08 | Onboarding | VT-12. Add welcome, local preferences, resume and reset. Use versioned project-local JSON and validated preferences IPC. Defer SQLite. Mark device and model checks pending. | Restart resumes the last saved step. Invalid settings recover safely. No account. |
| 09 | Production architecture and release readiness | Centralize metadata, availability and desktop configuration. Review storage, improve About, validate local builds and document future releases. Defer packaging. | Tests, renderer build and static validation pass. Record outstanding Windows checks. |
| 10 | Shortcuts | VT-01. Add opt-in global toggle activation for a visual preview using Electron. Defer push-to-talk feasibility. | Test conflicts, rollback, repeat suppression, timeout, reset and cleanup. Verify focus and in-app Esc manually. |
| 11 | Audio | VT-03. Add explicit mic test and capture with bounded mono 16 kHz PCM, level meter, silence and cutoff. Connect onboarding. | Device loss, denial, silence and 90 s stop release tracks. |
| 12 | Widget | VT-02. Add a non-activating overlay driven by the session state machine. | No focus theft or duplicate sessions. Stop and cancel are distinct. |
| 13A | Speech recognition foundation | VT-03/09. Define adapters, catalog, in-memory requests and validated preview. Keep execution disabled. | Synthetic success and failure tests pass. Production reports unavailable. |
| 13B | Resource verification | Review and verify project-local engine and multilingual model resources, licenses, compatibility and transport. | Provenance, integrity and no-audio-on-disk requirements verified before execution. |
| 13C | Offline transcription and benchmarks | Integrate verified local inference. Return preview first. Finish onboarding practice with a real clip. | Offline sentence works. Kill worker and retry. Measure quality and latency. No persistent audio. |
| 14 | Insertion | VT-04. Implement target identity, editable-field checks, safe preview and recovery. Start with Notepad. | Run PRD compatibility matrix. Unknown target always previews. |
| 15 | Dictionary | VT-07. Add local CRUD and longest whole-phrase matching. | Verify overlaps, Unicode, restart and conflicts. |
| 16 | Local rewriting | VT-05. Add optional llama.cpp worker and verified model import. Limit input, time and output. Preserve originals. | No model, timeouts and changed amounts recover safely. |
| 17 | Mode router | VT-05. Implement four strategies and compare-before-accept UI. Give Developer basic mapping now. | Natural avoids LLM. Professional unavailable without a model. |
| 18 | Hinglish | VT-06. Add script preferences, protected tokens and bilingual evaluation harness. | Report held-out results by language and script. |
| 19 | Developer | VT-05/07. Extend rules for identifiers, routes and package names. Keep commands inert. | Test useEffect, /api/user, npm install and normal prose. |
| 20 | Corrections | VT-08. Derive a suggested phrase from explicit edits with approve, edit and ignore. | Only an accepted mapping survives restart. |
| 21 | History | VT-10. Add optional storage, search, retry, deletion and expiry with a fake clock. | Off writes nothing. Clear and expiry remove results. |
| 22 | Model manager | VT-09. Add manifest, download progress, checksum, cancellation, disk checks and atomic activation. Connect setup. | Corruption leaves old model active. No download on launch. |
| 23 | Tray | VT-11. Add single instance, pause, quit and opt-in startup. | Quit frees the worker, mic and shortcut. |
| 24 | Settings | VT-12. Wire every control to its actual adapter. Complete onboarding and reset. | Restart persists choices and no placeholder remains. |
| 25 | Recovery | Inject timeouts, lost devices, late callbacks and interrupted writes. | Original text stays recoverable. No duplicate insert. |
| 26 | Privacy | Audit IPC, permissions, navigation, logs, local data and network behavior with dummy inputs. | No audio or transcript leakage. Deny unknown IPC senders. |
| 27 | Latency | Measure cold and warm stages using PRD protocol. Optimize the largest measured delay. | Record p50 and p95 before and after on identical hardware. |
| 28 | Memory | Add idle model unload and resource cleanup. Profile repeated sessions. | Compare idle and peak memory over 20 cycles. |
| 29 | Regression | Unify unit, IPC integration and end-to-end tests. Add deterministic fake workers for CI. | Fresh checkout passes with no mic or model required for CI. |
| 30 | Compatibility | Run accessibility and app matrix with disposable text. | Record versions, preview-only cases and failures. |
| 31 | Diagnostics | Add local opt-in timing and error codes with redacted export preview. | No content, credentials or personal paths in export. |
| 32 | Stable release | Review all twelve IDs, licenses, checksums, smoke tests, upgrade and rollback. Prepare local v1.0 candidate. | Block on safety failures. Publish only on explicit instruction. |
| 33 | Prompt mode | Structure spoken instructions without adding requirements. | Review missing or invented constraints. |
| 34 | Commit mode | Draft conventional commit text from supplied facts. | No Git action or invented changes. |
| 35 | Snippets | Add explicit triggers, conflicts and preview. | No accidental inline expansion or auto-send. |
| 36 | Application profiles | Map approved app identities to mode preferences with manual override. | Unknown apps use default. No page scraping. |
| 37 | Selected text | Rewrite explicit selection with local preview and confirmation. | Reject changed target or stale selection. |
| 38 | Project vocabulary | Opt-in scan approved filenames and dependencies. Exclude secrets, links and vendor trees. | Preview and approve before import. Remove by project. |
| 39 | Streaming | Show provisional segments and merge overlap. Insert only final text. | Cancel removes partials. No duplicates. |
| 40 | Marathi | Evaluate Marathi and mixed speech with native reviewers. | Document script, meaning and technical term accuracy. |

## Release and cost controls

- 09 prepares the Development Alpha for future releases. 14 is the first usable offline dictation candidate. 24 closes feature work. 32 is the stable release gate. 33–40 are optional. Notes mode, dictionary transfer and local insights stay in the backlog.
- Build locally by default. No CI credits, store fees, domains, paid certificates, trials or cloud services required. If distribution terms change, keep a local installer and source build. Verify third-party notices. Explain unsigned Windows warnings without advising users to disable protections.
- Before release, record artifact name, SHA-256, version, supported OS, model source and license, upgrade test and known issues. Preserve the last working installer. Back up local settings before migrations and test restoration with dummy data. Publishing requires a separate explicit instruction.
- Codex usage depends on the user's access. Stop if credits or payment are requested. All project commands must work without Codex once dependencies are available.

## Episode 08 architecture adjustment

The approved development store is version 1 JSON in `.voxtype-data/preferences.json`,
resolved from the trusted project root. This replaces the earlier SQLite
plan for preferences. Database work is deferred. The main-process service
serializes changes through a replaceable adapter. A sandboxed preload exposes
only preferences operations, and main validates the sender, frame, URL and
payload. A successful final save gates completion. Unreadable, invalid or
future files are preserved, with reload and temporary use available.
History and audio retention stay off. The dictionary remains in memory.

## Episode 09 roadmap adjustment

Production architecture and release readiness replace the original alpha
packaging scope. Defer Windows packaging, installer generation and public
deployment until core voice typing works. Publishing still requires explicit
approval. See the [release guide](docs/RELEASE.md) for version milestones,
privacy and license checks, installer testing, checksums and rollback.

Keep the Episode 08 JSON adapter and data in place. Electron main uses
`app.isPackaged` to select development storage and blocks packaged startup
until a writable per-user adapter and migration checks are ready. The
renderer uses public metadata and a feature registry for About and status
labels. Run `npm test`, `npm run build` and `node scripts/validate-build.cjs`
in order. Static validation checks local artifacts without launching Electron.

## Episode 10 activation boundary

Toggle is the only supported activation mode. Electron globalShortcut
reports presses without a reliable release signal. Defer push-to-talk
until a privacy-preserving release mechanism is feasible. Do not collect
ordinary keys. Episode 11 will address microphone access separately.

Version 2 JSON loads valid version 1 settings with shortcuts disabled and
saves the upgrade on the next real change. An explicit opt-in allows
registration on subsequent launches. Choose Ctrl + Shift + Space (default),
Ctrl + Alt + Space or Ctrl + Shift + F8. The manager in Electron main
registers a candidate, saves the change and then releases the old key.
Conflicts and failed saves keep the previous binding. Saved intent and live
registration are separate. Disable, reset, temporary mode and quit release
the key and cancel the preview.

The sandboxed renderer uses named operations and subscribes to status
snapshots. The preview controller reuses the session reducer, rejects
stale callbacks, filters rapid repeats and cancels after 30 seconds. It
never captures audio. See [manual Windows verification](README.md#manual-windows-shortcut-checks).

## Episode 11 microphone boundary

An explicit Settings action opens a short-lived permission window for
main-frame audio only. Device listing is user-initiated. Onboarding
provides guidance without requesting access. Shortcut previews and real
tests exclude each other. Saved shortcut consent never authorizes audio.

The session reducer tracks permission, capture, finalization and outcomes.
The analyser drives a live meter and the orb. The zero-output worklet mixes
and filters the signal into bounded 16 kHz mono Float32 PCM, up to 1,440,000
samples. Warn at 80 seconds and stop at 90. Energy checks can include
background noise and provide no speech recognition. Validate, clear and
discard audio in memory. Release tracks on cancellation, device changes,
hidden windows, navigation, errors and shutdown. See the
[audio pipeline](README.md#audio-pipeline) and [manual checks](README.md#manual-windows-microphone-checks).
Whisper integration remains deferred to Episode 13.

## Episode 12 implementation

The dashboard and floating widget use separate local HTML entries, preloads
and Electron sessions. The dashboard owns the only microphone stream and
bounded worklet buffer. Main coordinates the session ID, permission window,
timeout and widget lifecycle. The widget can acknowledge status and stop
or cancel its own session. It receives normalized meter data and timing.
It never receives audio, device identifiers or shortcut configuration.

The manager creates a hidden window on demand and uses `showInactive()`
after the first state acknowledgment. It chooses the pointer display once,
uses work area coordinates in DIP and repositions when displays change.
Indicator failure interrupts capture. Manual tests still end on minimize.
Only approved shortcuts can continue while minimized. Stop validates and
discards, while Cancel discards immediately. Lock and suspend revoke approval.

Version 3 preferences keep existing shortcuts in preview mode on migration.
Recording requires a successful foreground test, granted OS access and
explicit consent each run. The Home demo uses sample values. See the
[Windows checklist](README.md#manual-windows-widget-checks) for native checks.

## Episode 13A implementation

The dashboard can query one readiness label from Electron main. The
production speech adapter is disabled. AI Models lists three planned
multilingual candidates with Base recommended. No verified resources are
bundled. The worklet still clears all captured audio and the widget retains
its existing capture feedback.

The new coordinator accepts one internal request at a time, consumes a
bounded PCM buffer, checks both IDs and rejects invalid or late replies.
Tests inject a synthetic engine. The
[design record](docs/SPEECH_RECOGNITION.md) separates the implemented
contracts from future resource verification and native process work.

## Episode 15 — Persistent personal dictionary

The dashboard manages a separate local dictionary through validated main-frame
IPC. The manual playground uses the same enabled vocabulary independent of
speech recognition. See the [dictionary guide](README.md#personal-dictionary)
for schema, limits, trie complexity, conflict recovery and manual checks.
Episodes 13C and 14 remain deferred pending AI runtime verification.

## Episode 17A — Local rule-based formatting

VT-05 and VT-07 use the existing dictionary Trie in a manual Writing Modes
playground. Natural, Clean and Developer restrict six saved rules differently.
See the [formatting guide](README.md#rule-based-formatting) for processing order,
protected spans, validation, complexity, limitations and manual verification.
Professional requires a model. Episode 19 extends Developer formatting.
Episodes 13C and 14 still await AI runtime verification.

## Episode 19 — Advanced Developer mode

VT-05 and VT-07 extend the existing formatter with bounded explicit naming,
route and HTTP requests, a technical vocabulary and allowlisted property
expressions. See the [Developer guide](README.md#advanced-developer-mode) for
syntax, priority, schema v5 preferences, costs, limits and manual checks.
All output is plain text. AI inference remains disabled.

## Progress log

| Episode | State | Evidence | Next action |
|---|---|---|---|
| 04 | Documents prepared | Three Markdown files | Place at project root |
| 05 | Architecture proposed | Process contracts above | Verify on Windows |
| 06 | Foundation implemented · 26 December 2026 | Windows x64, Node 26.13.0, npm 11.20.0. All 6 Node tests passed. Vite built relative JS and CSS assets, both verified on disk. `npm.cmd run dev` built and launched Electron 45.8.2 via `npm start`. Windows UI Automation verified the title, welcome, both statuses, Explore setup, all three steps, Back and window close. Electron restrictions reviewed in source. | Manually run `npm.cmd start` disconnected, check Tab and Enter in both directions and confirm no microphone prompt. Runtime security probes remain unverified. Episode 07 design is next. |
| 07 | Design implemented, Windows UI checks pending | Six screens, responsive sidebar, light/dark/system themes, SVG voice and widget previews, setup preview and temporary dictionary. `npm.cmd test` passed 9/9 including the original 6 session tests. `npm.cmd run build` passed with 33 modules and local relative assets. No changes to Electron, packages or persistence. | Follow the README smoke check for navigation, keyboard and dialog focus, themes, reduced motion, modes, dictionary and previews at 900 × 650 through 1920 × 1080. Electron was not launched for this episode. Episode 08 remains unstarted. |
| 07.1 | UI polish implemented | Refined type, Home spacing, mode cards, sidebar feedback and app-local native theme handling. Preserved the Windows frame. `npm.cmd test` passed 9/9 and `npm.cmd run build` passed. Initial Electron run measured all six screens in both themes at 900 × 650, 1024 × 768, 1280 × 800, 1440 × 900 and 1920 × 1080 with no horizontal overflow. Checked renderer captures, Tab focus, rail labels and dictionary input focus. | Recheck final spacing and Light mode after fixes. Inspect the native caption and snapping on Windows. Synthetic Enter did not activate the buttons during the initial check. Manually verify Enter, Escape and focus return before Episode 08. |
| 08 | Onboarding and local preferences implemented | Four resumable steps, theme, sidebar, language, writing mode, restart, confirmed reset and temporary recovery. `npm.cmd test` passed 32/32 including 9 prior tests. Isolated fixtures covered concurrent writes, interrupted saves, invalid data, link containment and IPC handler validation. Main and preload syntax checks passed. `npm.cmd run build` passed with 37 modules and relative local assets. | Electron was not launched. Verify the live preload bridge, first paint, keyboard navigation, relaunch at each step, returning Home, reset and storage recovery using the README. Episode 09 storage review and packaging remain pending. |
| 09 | Production architecture and release readiness implemented | Metadata, feature states, desktop configuration, About, build validator, changelog and release guide. `npm.cmd test` passed 45/45 including all 32 prior tests. `npm.cmd run build` transformed 40 modules. `node scripts/validate-build.cjs` passed for local renderer and Electron files. No installer generated. | Electron was not launched. Check About, themes, keyboard focus, offline startup, live IPC, preference recovery and relaunch on Windows. Episode 10 covers shortcuts. |
| 10 | Opt-in global toggle and visual preview implemented | `npm.cmd test` passed 67/67 including 45 prior cases. Fake adapters and clocks covered registration, conflicts, rollback, repeat filtering, timeout, stale IDs and cleanup. Migration, IPC and preload subscription tests passed. Static React markup checks passed. `npm.cmd run build` transformed 45 modules. `node scripts/validate-build.cjs` passed. | No Electron launch or live shortcut registration. User verification remains for Windows conflicts, focus, repeats, restart, Escape and cleanup. Episode 11 covers explicit microphone setup and audio. |
| 11 | In-memory microphone test implemented | `npm.cmd test` passed 105/105 including 67 prior cases. Synthetic signals, fake media, timers, permission and preview tests passed. Static React markup checked with synthetic states. `npm.cmd run build` transformed 50 modules and emitted a local capture worklet. `node scripts/validate-build.cjs` passed. | No Electron launch, live recording or real shortcut registration. Verify permissions, devices, worklet loading, feedback, timeout and release on Windows. Episode 12 covers the widget. |
| 12 | Floating widget and opt-in recording implemented | `npm.cmd test` passed 131/131 including 105 prior cases. Mock windows, displays, shortcuts, permissions and synthetic audio covered consent, parallel requests, failure recovery and cleanup. Static React markup passed. `npm.cmd run build` transformed 54 modules. `node scripts/validate-build.cjs` passed for both entries and the worklet. | No Electron launch, live microphone, native shortcut or Windows interaction tests. Check focus, DPI, minimized recording, interruption and release manually. Episode 13 remains unstarted. |
| 13A | Offline speech recognition architecture implemented | `npm.cmd test` passed 165/165, including the previous 131 cases. Synthetic audio and injected adapters covered bounded requests, cleanup, timeouts, stale results and failure recovery. Static React markup checks passed. `npm.cmd run build` transformed 56 modules. `node scripts/validate-build.cjs` passed for both entries, the worklet and speech modules. | No Electron launch, microphone use, live shortcut, model download or inference. Verify AI Models on Windows. Episode 13B resource review remains pending. |
| 13B Part 1 | Compatibility research complete · CONDITIONAL GO for verification only | [Setup and safety review](docs/WHISPER_SETUP.md) records the Windows x64 CPU candidate, Tiny Q5_1 trial, published model and archive digests, resource estimates and Windows console output constraint. Documentation only. The 165 tests are the 13A baseline. No tests, builds, AI resource downloads or execution in Part 1. | Keep inference disabled. Part 2 must resolve archive bytes and provenance, DLL containment, CPU compatibility, no-install operation and private in-memory output before approval. |
| 13B Part 2 | Documentation review complete · Candidate C, neither artifact approved | [Updated safety review](docs/WHISPER_SETUP.md) identifies the later model-loader fix, guarded plain stdout path, unresolved Windows DLL inventory and WASM memory configuration. Architecture GO, download HOLD, execution NO-GO, production NO-GO. No resource downloads, tests, builds or inference. | Keep the adapter disabled. Seek a patched, publisher-documented CPU package and review its exact source and manifest before reconsidering acquisition. |
| 15 | Implemented · Windows UI verification pending | 188/188 tests passed including 23 new cases. Production build transformed 58 modules. Static validation passed. Isolated fixtures covered reload, conflicts, interrupted writes and reset isolation. React escaped highlighted markup in a local rendering check. | Check dialog focus, themes, filtering, restart persistence and recovery in a disposable checkout. Keep inference disabled. |
| 17A | Implemented · Windows UI verification pending | 239/239 tests passed including 51 new cases. Production build transformed 63 modules and static validation passed. Synthetic tests cover old preferences, safety fallback, Unicode, mode restrictions and original/output ranges. | Verify Settings persistence, keyboard use, highlights, Restore original and both themes in a disposable checkout. Keep inference disabled. |
| 19 | Implemented · Windows UI checks pending | 309/309 tests passed including 70 new cases. Vite built 65 modules and static validation passed. Synthetic cases covered identifiers, MERN, precedence, protected text, modes, ranges and v4 migration. | Verify sample selection, keyboard navigation, themes and settings persistence in a disposable checkout. Keep inference disabled. |
| Sprint 01 | Integrated source · Real inference blocked | 334/334 tests including 25 new synthetic cases. Vite transformed 65 modules and static validation passed. Home dictation, in-memory WAV, private CLI pipes and formatting worker implemented. No real runtime, model, live audio or benchmark. | Downloads on hold by user decision. Follow [resource gates](docs/WHISPER_SETUP.md) before acquisition and obtain separate execution approval. No insertion or packaging. |

