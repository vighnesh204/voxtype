# Changelog

## Unreleased

### Added

- Sprint 01 connects a separately authorized Home recording to a gated
  CPU CLI adapter and an in-memory formatting worker. Review supports
  original and editable text, cancellation, retry and clearing. Existing
  tests and shortcut recordings still discard audio. Synthetic checks pass.
  Runtime downloads are on hold and live speech recognition stays disabled.

- Episode 19 extends Developer mode with five naming styles, 24 technical
  phrases, eight property expressions, API routes and HTTP status text.
  The playground gains examples and collapsible help. Five independent
  switches use preferences v5 with in-memory migration from v1–v4.
  Personal vocabulary takes priority over built-ins. Output stays inert.

- Episode 17A adds a manual Writing Modes playground with deterministic
  JavaScript formatting, dictionary matching, protected spans, comparison
  highlights and per-rule counts. Six Settings controls persist in schema v4.
  Valid v1–v3 preferences migrate in memory until the next change.
  Professional rewriting and speech integration
  remain unavailable. No AI runtime was activated.

- Persistent local dictionary with validated atomic saves, category and status
  filters, editing, disable controls, confirmed deletion and recovery messages.
- Unicode-aware longest phrase matching and an in-memory text playground with
  highlighted replacements. Episodes 13C and 14 remain deferred pending AI
  runtime verification. Speech recognition and automatic correction stay off.

- Offline speech recognition foundation with a disabled production adapter,
  validated in-memory PCM handoff, cancellation, timeouts and bounded results.
- Read-only dashboard engine status, planned multilingual model catalog
  and reusable plain-text preview. Recording still discards audio.
- Synthetic adapter tests, build checks for test fixture leaks and a
  [speech recognition design](docs/SPEECH_RECOGNITION.md).

- Independent recording widget with a live level display, timer, Stop,
  Cancel and brief validation feedback. It opens without requesting focus
  on the pointer's display and responds to work area changes.
- Separate shortcut recording opt-in after a successful microphone test
  and a current permission check. A saved choice requires fresh approval
  each run. Preview and the Home demo keep the microphone off.
- Mock window, permission, lifecycle, display, audio and IPC coverage,
  plus local build checks for both renderer entries.

- Windows Electron desktop shell with local React screens, navigation, themes
  and an independent session state reducer.
- Resumable onboarding, local language and writing preferences, confirmed
  reset and temporary recovery when storage is unavailable.
- Widget, voice state and writing examples.
- Central product metadata, feature availability and a Settings About section
  showing the development channel, version, storage and dictation status.
- Static renderer build validation, automated release checks and a
  [release guide](docs/RELEASE.md).
- Optional global toggle shortcut with three predefined combinations, live
  registration status, conflict recovery and cleanup on disable, reset or quit.
- Visual shortcut previews on Home with a stop control and 30-second timeout.
  The microphone stays off. Push-to-talk feasibility remains open.
- Explicit Settings microphone test with input selection, an audio-only
  permission window, live levels, elapsed time, Stop and Cancel.
- In-memory mono 16 kHz Float32 capture with a local AudioWorklet, silence
  and clipping feedback, an 80-second warning and a 90-second limit.

### Changed

- Separated desktop configuration from saved preferences. Packaged storage
  remains deferred along with Windows packaging and deployment.
- Version 3 preferences migrate version 1 with shortcuts disabled and preserve
  version 2 shortcut choices in preview mode.
- One dashboard audio service supports manual tests and authorized shortcuts.
  Only shortcut recordings can continue minimized, with a visible widget.
  Indicator loss, lock and suspend interrupt capture.
- Shortcut previews and microphone tests exclude each other. Tests release
  the microphone on completion, cancellation, device changes or hiding the
  window. Audio is discarded without saving or uploading.

Transcription, text insertion and AI rewriting remain unavailable.
