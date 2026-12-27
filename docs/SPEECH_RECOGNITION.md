# Offline speech recognition

## What works in Episode 13A

VoxType can report that its local speech engine is unavailable. AI Models
lists proposed multilingual candidates. The production adapter cannot
initialize or run inference, even if someone puts files in the runtime
directory. There is no download, import, command runner or network service.
No accuracy, latency or resource-use measurements have been made.

The request coordinator, validators and preview component are implemented.
Only Node tests inject a working synthetic adapter. The feature registry
marks the catalog available and transcription planned. Dictation stays
unavailable.

### Current production paths

- A manual audio test or an approved recording shortcut starts the existing
  Episode 12 flow. Main owns recording IDs, consent and widget visibility.
  The dashboard owns the stream. The worklet mixes, resamples, validates,
  clears its recording buffer and returns only an outcome, count and clipping
  flag. The widget keeps its capture feedback. Recording needs no model.
- Opening AI Models invokes `window.voxtype.transcription.getStatus()`.
  Main checks the dashboard web contents, exact main frame, local URL and
  zero arguments. The only successful payload contains a readiness label
  from a fixed list. Exceptions become fixed error codes. The widget has no
  speech bridge. Neither renderer can pass paths, select a model, submit PCM
  or invoke the adapter.
- Main removes the status handler on dashboard close. Both close and
  application quit dispose the coordinator idempotently. Permission rules,
  recording consent, preferences and history settings are unchanged.

## Internal contracts

### Models and trust

`src/core/transcription/catalog.js` contains public planning data only.

| Model ID | Intended role |
| --- | --- |
| `whisper-tiny` | Evaluate on constrained devices |
| `whisper-base` | Proposed balanced default for mixed Hindi and English |
| `whisper-small` | Compare on more capable devices |

All candidates are multilingual. English-only variants are excluded.
GGML in a `.bin` container is a candidate format for the proposed
whisper.cpp integration. Confirm the exact artifact format against the
chosen engine before accepting it. Source, license, version, byte count and
SHA-256 are explicitly unset. Installation and verification are false.

`desktop/transcription/engine.cjs` defines a disabled adapter and a
readiness policy. A trusted future adapter must report installation and
verification separately for engine and model. Main compares the model ID,
engine, multilingual capability, proposed format and compatibility flag.
Possible states are `engine-unavailable`, `model-unavailable`,
`verification-required`, `incompatible`, `ready`, `busy` and `error`.
The report is an internal contract. Actual provenance and integrity checks
are deferred. Existing files and renderer claims confer no trust.

| Adapter operation | Responsibility |
| --- | --- |
| `getStatus(context)` | Report evidence for the selected candidate without executing it |
| `initialize(context)` | Resolve on successful preparation or reject |
| `transcribe(input)` | Borrow validated PCM until completion or cancellation and return structured data |
| `cancel(context)` | Interrupt the matching work and release any borrowed input |
| `dispose()` | Release adapter resources safely on repeated shutdown |

### In-memory handoff

`createTranscription().submit(input)` is main-internal. A future caller
must own a finalized, authorized recording. It supplies the positive,
increasing main-process `sessionId`, `pcm`, `sampleRate`, `channels` and
optional `language` and `modelId`. The language snapshot uses the existing
input choices `auto`, `english`, `hindi` or `hinglish`. They describe user
intent. Mapping them to a real engine needs verification. Output conversion
and rewriting are separate future features.

1. Reserve one session and allocate a distinct increasing request ID.
   Reject overlapping submissions immediately. A reserved recording ID is
   consumed even on failure. A retry requires a fresh recording.
2. Require a fixed, exclusive Float32Array with a backing store of at most
   5,760,000 bytes. Only mono 16,000 Hz PCM up to 1,440,000 samples
   (90 seconds) is accepted. Shared and resizable storage are rejected.
3. Transfer the backing store with structured clone. The caller's view
   detaches. If rejected before transfer, the caller still owns the samples
   and must clear them. A used subarray may be shorter than the allocation.
   Never reuse a transferred recording buffer.
4. Reject non-finite samples and amplitudes outside [-1, 1] throughout the
   clip. Reuse Episode 11's energy check. Empty clips, clips below 300 ms
   and fewer than three qualifying 20 ms windows at 0.01 RMS stop early.
   This is an energy heuristic. Noise can pass and quiet speech can fail.
5. Check readiness, initialize and ask the adapter to transcribe. The
   adapter borrows the view exclusively and must never detach or retain it.
   Each request has an AbortSignal and immutable IDs and preferences.
6. Validate the reply before returning it. Zero the owned backing store,
   drop the reference and clear the timer on success, failure, cancellation
   or timeout. Coordinator state retains only the phase, IDs and error code.

This handoff is exercised with synthetic buffers. No production audio
route crosses from the worklet to main in 13A. Before enabling one, add
an explicit, one-use transfer bound to the active authorized session,
with bounds enforced at both ends. Transfer before the worklet clears the
buffer and adapt cleanup for detached views. Manual microphone tests must
keep discarding. Verify the actual copy and ownership behavior of the
selected Electron transport. Keep sample scans and inference off the UI
thread. Measure the bounded validation cost before enabling it on live input.

### Lifecycle and errors

The coordinator starts idle and moves through validating, checking,
preparing and transcribing to completed, cancelled or error. A new valid
session may replace the terminal state. There is no request queue.
`cancel(sessionId, requestId)` only affects the active pair. A timer covers
validation, readiness, preparation and inference. The default of 30 seconds
is a configurable engineering limit, with an allowed range of 1 to 300,000
milliseconds. A monotonic deadline also rejects a late reply before a
delayed timer can fire. Old promise completions cannot finish a newer request.

Timeout, explicit cancellation and shutdown settle without waiting for a
stalled adapter. Abort and adapter cleanup are cooperative in JavaScript.
Blocking native code requires separate process supervision. Clearing owned
arrays cannot guarantee erasure of runtime copies, OS paging, crash dumps
or a misbehaving adapter's private memory.

Failures carry a fixed code, such as `invalid-audio`, `silent`,
`initialization-failed`, `timeout`, `cancelled`, `stale-result`,
`invalid-result` or `no-speech`. The UI maps codes to readable messages.
Raw exceptions, PCM, transcripts and file paths stay out of logs.

### Output and review

A successful reply must supply matching `requestId`, `sessionId` and
nonblank string `text`. The limit is 16,000 UTF-16 code units. Optional
fields are `modelId`, `detectedLanguage`, `durationMs`, `processingTimeMs`
and `segments`. Omit unknown values. The model must match the request.
Durations use nonnegative integer milliseconds. Audio duration cannot
exceed the submitted clip. Each segment requires ordered, non-overlapping
`startMs` and `endMs` within the clip and nonblank text. Limits are 450
segments and 16,000 aggregate segment text units. Unexpected fields,
accessors and malformed values fail validation. No confidence is inferred.

The reusable preview renders text as escaped React children. Only engine
status is connected in production. There is no persistence, history,
command interpretation, clipboard integration, insertion or sending.

## Episode 13B preparation

Main reserves project-relative locations `.voxtype-runtime/whisper/bin/`
and `.voxtype-runtime/whisper/models/`. The root is Git-ignored. Episode
13A calculates these paths without creating, scanning or populating them.
Before any execution, separately review the following.

- Identify an authoritative distribution or reproducible build, exact
  source revision, publisher, licenses and redistribution terms for the
  engine, helper, dependencies and each model. Confirm Windows architecture,
  CPU compatibility and required DLLs. Record independently trusted digests
  and byte counts for each pinned artifact.
- Validate canonical paths, regular files and approved filenames. Reject
  symlink, junction, hard-link and traversal escapes. Protect against file
  replacement between verification and use. Review DLL search behavior,
  integrity failures, interrupted staging and rollback. Never search PATH
  or accept a renderer-supplied path or command.
- Verify the real input and output protocol. Does the chosen release support
  bounded memory input, structured output, mixed speech, language hints,
  interruption and predictable cleanup without creating files? Which
  timestamp units, text encoding and error signals are actually available?
  Keep execution disabled if these requirements cannot be established.

### Proposed process boundary

Prefer a separately supervised local helper wrapping a verified library,
with a bounded, versioned message format over private pipes. A verified
command-line program is another option only if its documented and tested
interface can meet the same memory and privacy contract. No stdin format,
command flag or bundled helper is assumed. Avoid loading native inference
into Electron main because a crash there could take down the app.

Main would select an absolute verified executable and fixed argument list,
with no shell interpolation, network listener or external service. Stream
bounded binary frames with backpressure and enforce output size before
decoding. Discard diagnostics containing user content. On cancellation,
timeout or crash, invalidate IDs, close pipes, stop the owned process and
its children if needed, await exit and release memory. Require a new
explicit action to retry. Verify no temporary audio files or network
traffic. None of this process execution is implemented in 13A.

## Episode 13C verification plan

With separately approved resources and consent, test offline capture,
silence, short input, device loss, maximum duration, cancellation at every
stage, worker crash, retry and repeated sessions. Confirm only genuine
text reaches review. Inspect logs and storage for leaks. Keep insertion
disabled. Run the PRD protocol on documented hardware with pinned resources.
Report cold start separately from 30 warm runs and report median and p95.
Use held-out English, Hindi and mixed-language examples. Evaluate error
rates, script, meaning, negation, numbers and technical terms with bilingual
review. No real audio belongs in this repository.
