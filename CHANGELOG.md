# Changelog

## Unreleased

### Added

- Windows Electron desktop shell with local React screens, navigation, themes
  and an independent session state reducer.
- Resumable onboarding, local language and writing preferences, confirmed
  reset and temporary recovery when storage is unavailable.
- Widget, voice state and writing examples plus an in-memory dictionary.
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
- Version 2 preferences preserve version 1 settings and start with shortcuts
  disabled. Only a successful opt-in enables registration on later launches.

- Shortcut previews and microphone tests exclude each other. Tests release
  the microphone on completion, cancellation, device changes or hiding the
  window. Audio is discarded without saving or uploading.

Transcription, text insertion and AI rewriting remain unavailable.
