# VoxType release guide

## Current status and lifecycle

VoxType is a Windows **Development Alpha**. The package version is `0.1.0`.
The renderer can be built locally. Dictation is unavailable. Episode 09
defers Windows packaging, installer generation and public deployment until
core voice typing works.

1. Develop locally. Record user-visible changes under [Unreleased](../CHANGELOG.md).
2. For each candidate, identify the source revision, tool versions, target
   Windows versions and CPU architectures. Run the checks below and record
   failures, limitations and test results in the [episode log](../EPISODES.md).
3. Once core voice typing works, review storage, privacy and licenses before
   preparing a local Windows candidate. Test the actual installer and rollback.
4. Require all twelve [MVP requirements](../PRD.md) and their safety,
   accessibility, quality and performance criteria to pass before stable.
   Missing evidence or a failed safety check blocks promotion.
5. Keep distribution manual. Only publish with separate explicit approval.
   Record the final artifact, checksum, version, compatibility, known issues,
   notices and recovery instructions. Archive the last verified candidate.

## Version policy

Read the current version from `package.json`. The channel is separate. At
a future version change, update the manifest and lockfile together and check
the About screen against both. For a published version, move its changes
from Unreleased to a dated entry and keep a fresh Unreleased section.

Use `MAJOR.MINOR.PATCH`. After 1.0, increment major for breaking changes,
minor for compatible features and patch for compatible fixes. During 0.x,
use minor versions for milestones, document incompatibilities and migrations,
and reserve patches for compatible fixes. Increment `alpha.N` for successive
candidates targeting the same version. Never replace a published artifact.
A prerelease sorts below the corresponding final version.

| Proposed milestone | Scope |
| --- | --- |
| `0.1.0-alpha.1` | Desktop foundation and onboarding |
| `0.2.0-alpha.1` | Shortcuts and microphone integration |
| `0.3.0-alpha.1` | Offline speech recognition |
| `0.4.0-alpha.1` | Universal text insertion goal, limited to verified targets with safe preview fallback |
| `0.5.0-alpha.1` | Dictionary and intelligent formatting |
| `0.6.0-alpha.1` | Local AI rewriting |
| `1.0.0` | Stable after all MVP gates pass |

These are proposals only. The first label describes foundation scope and
sorts below today's local version. Before distribution choose a version
that upgrades correctly from any previously distributed build.

## Development and packaged configuration

- Vite produces relative local assets in `dist/`. Both `npm run dev` and
  `npm start` use the local Electron runtime. The former builds first.
  A production renderer build leaves Electron in development mode.
- Main supplies Electron's `app.isPackaged` to `desktop/config.cjs`.
  Only explicit development mode selects project storage. Packaged or
  unknown mode exits before opening preferences or creating the window.
- The renderer gets public product information from `src/core/metadata.js`
  and capabilities from `src/core/features.js`. Neither controls privileges.
  Availability describes this build. The preferences service separately
  reports storage problems and temporary mode.
- Development uses version 3 JSON at `.voxtype-data/preferences.json`.
  Version 1 loads with shortcuts disabled. Version 2 retains registration
  in preview mode. The next actual change saves version 3. A saved recording
  preference still requires a new test and approval on launch.
  Test all three schemas with disposable data before an upgrade or rollback.
  The service can reuse its read/save contract with a future adapter.
  Today's adapter deliberately limits paths to the project.

### Storage compatibility before packaging

Choose a writable per-user directory in main using trusted Electron paths.
Keep mutable data separate from installed files. Retain path containment,
link rejection, bounded schema validation, exclusive staging, atomic
replacement, serialized changes, stale-write checks and narrow IPC. Never
accept a storage path from the renderer or silently copy development data.

Test fresh profiles, compatible upgrades, conflicting writers, interrupted
writes, invalid and newer files, access denial, retry, temporary use and
confirmed reset with disposable data. Back up before migrations, test
restoration and preserve unreadable or unsupported data. Keep the schema
version independent of the app version. Packaged storage, migration and
SQLite remain deferred.

## Local verification

With the existing dependencies available, run in order from the project root.

```bat
npm test
npm run build
node scripts/validate-build.cjs
```

Stop on a nonzero exit. Use `npm.cmd` in PowerShell if needed. Require the
existing tests and new success and failure cases to pass. Use only isolated
fixtures for storage and validation. Add runtime integration tests when
native capabilities arrive.

The validator checks the desktop entry points, both preloads and supporting
module files. It checks `dist/index.html` and `dist/widget.html`, including
local scripts, module preloads and styles in `dist/assets/`. Review generated
widget filenames against the dedicated session's resource allowlist.
It also checks the renderer references one local capture worklet with the
expected processor registration.
It rejects unexpected files, links, external or absolute references, CSS
imports and URLs, and common private-data markers. Resolve the reported
problem in the source or build inputs, rebuild and rerun all checks.

**Limits.** The check targets today's Vite layout. Review its allowlist and
tests before adding fonts, images, dynamic chunks or other resources. Its
markup and credential checks are heuristic and may miss encoded data or
flag harmless content. It never executes bundles. It cannot verify runtime
network behavior, permissions, IPC, model quality, licensing or installer
integrity. Manually review the artifact contents.

### Manual acceptance

Use a disposable Windows checkout with dependencies available offline.
Run `npm start` and the [README walkthrough](../README.md#verification).

- [ ] Resume setup after closing at each step. Finish, reopen Home and test
      saving, recovery, temporary mode and confirmed reset.
- [ ] Check Settings → About for the logo, manifest version, Development
      Alpha, accurate storage status and unavailable dictation.
- [ ] Verify keyboard navigation, focus return, system/light/dark themes,
      reduced motion, resizing and readable status labels.
- [ ] Verify preview controls stay local, no unexpected permissions appear
      and the dashboard preload exposes only approved preferences, microphone,
      shortcut and read-only speech status operations. Check that AI Models
      reports an unavailable engine and disabled downloads. Exclude the local
      runtime and synthetic test engine from release artifacts.
      Follow the [shortcut checks](../README.md#manual-windows-shortcut-checks)
      for opt-in, conflict recovery, focus and cleanup.
- [ ] Run the [microphone checks](../README.md#manual-windows-microphone-checks).
      Verify explicit activation, permission denial, worklet loading,
      release on every exit and no residual audio.
- [ ] Run the [widget checks](../README.md#manual-windows-widget-checks).
      Confirm non-activating display, visibility during minimized capture,
      mixed-DPI positioning, explicit consent, indicator loss and shutdown.
      Verify the widget bridge cannot request media or start a session.
- [ ] Before packaging, verify offline dictation, cancellation, silence,
      timeout, stale results, worker recovery and safe insertion on Windows.
      Require preview for unsafe or changed targets and never auto-submit.

### Privacy and licensing

- [ ] Review the artifact, logs and fixtures for credentials, paths, local
      preferences, audio, transcripts, personal data and development files.
- [ ] Check sandboxing, context isolation, disabled Node integration, CSP,
      navigation and permission denials, sender and payload validation.
      Confirm offline startup and absence of telemetry or automatic updates.
- [ ] Verify history defaults off, raw audio is never retained and future
      capture requires explicit action. Review opt-in retention and deletion
      before enabling history.
- [ ] Inventory exact locked versions and what ships, including Electron,
      bundled components, transitive dependencies and any future native
      binaries, assets and model weights. Verify provenance, redistribution
      terms, notices, attribution and any source obligations. Include required
      notices. Block distribution for unresolved rights or costs.

## Future Windows distribution

After the core voice gate, select a maintained no-cost packaging tool in a
separate review. Prefer a per-user offline installer without elevation.
Allowlist runtime files, local renderer assets, required native components
and notices. Exclude tests, private data, development tools and unapproved
models. Verify native compatibility and keep writable data outside the bundle.

1. On clean standard-user Windows profiles, check install, offline first
   launch, app identity and version, onboarding, restart and core functionality.
   Ensure no unexpected services, startup entries or permission prompts.
2. Verify upgrade with disposable saved settings, interrupted installation,
   repair or retry, uninstall, documented user-data handling and reinstall.
   Check unrelated files survive. Record results per supported configuration.
3. Once the final installer bytes are fixed, run
   `Get-FileHash -Algorithm SHA256 -LiteralPath <installer-path>` with the
   actual quoted file path. Record the filename, byte count, architecture,
   version and digest. Recompute on a separate copy and compare with the
   trusted release record before opening. Reject mismatches. A checksum
   alone cannot establish publisher identity.
4. For rollback, stop distribution, close the app and preserve current data.
   Verify the previous installer against its recorded hash. Reinstall the
   compatible build and, only if needed, restore its pre-upgrade backup.
   Preserve newer files separately. Recheck offline launch, preferences and
   dictation. If no safe downgrade exists, keep distribution paused.

Keep builds local and offer source or verified artifacts only through an
approved free channel. Require no paid certificate, store account, hosted
CI, payment details or subscription. Explain any unsigned Windows warnings
and keep protections enabled. If a distribution method requires payment or
cannot meet safety requirements, defer it and keep local builds available.
