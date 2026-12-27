# Offline speech recognition

## Sprint 01 status

**Real recognition is unavailable.** The user put downloads on hold.
No native executable, model, DLL or archive was downloaded or run. The
production adapter has no approved inventory and reports engine unavailable.
The tests exercise simulated pipes and synthetic PCM, including actual Node
worker formatting. They cannot establish recognition accuracy, Windows
compatibility or end-to-end Electron behavior.

### Authorization and data flow

Home and AI Models read a fixed readiness label. Only a trusted foreground
dashboard can start a Home dictation with an active user gesture. Main
checks readiness and completed onboarding, snapshots the input language,
writing mode, formatting choices and developer options, and reads a private
dictionary snapshot without changing the dictionary editor's baseline.
Unavailable vocabulary yields a warning. Professional remains blocked.

Settings tests and existing shortcut sessions remain summary-only. This
preserves their discard-only consent. Home dictation alone enables PCM
delivery from the worklet. Main grants microphone access under the existing
visible-widget checks. An eligible finalized clip can be submitted once
through the microphone bridge with the matching main-owned session ID,
original frame and exact local document. The renderer cannot supply paths,
model selection, arguments or a launch command. The widget receives no PCM
or transcript. Capture ends before inference and a retry needs a fresh start.

## Internal contracts

### Models and trust

`src/core/transcription/catalog.js` contains public planning data only.

| Model ID | Intended role |
| --- | --- |
| `whisper-tiny` | Sprint 01 pinned candidate for the Home path |
| `whisper-base` | Proposed balanced default for mixed Hindi and English |
| `whisper-small` | Compare on more capable devices |

All candidates are multilingual. English-only variants are excluded.
GGML in a `.bin` container is a candidate format for the proposed
whisper.cpp integration. Confirm the exact artifact format against the
chosen engine before accepting it. Source, license, version, byte count and
SHA-256 are explicitly unset. Installation and verification are false.

`desktop/transcription/engine.cjs` gates the CLI adapter on a reviewed
inventory. Its readiness policy requires separate installation and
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

`createTranscription().submit(input)` is main-internal. Its caller
must own a finalized, authorized recording. It supplies the positive,
increasing main-process `sessionId`, `pcm`, `sampleRate`, `channels` and
optional `language` and `modelId`. The language snapshot uses the existing
input choices `auto`, `english`, `hindi` or `hinglish`. They describe user
intent. English and Hindi map to en and hi. Auto and Hinglish use auto.
Roman Hinglish is not guaranteed. Output conversion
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

The worklet copies only the used samples into a transferable buffer,
clears its original storage and transfers the copy to the dashboard.
Context isolation and IPC can create further copies. Renderer, preload and
main clear owned samples after handoff or rejection. Actual Electron copy
semantics, main-thread validation and WAV conversion costs need measurement.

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

Home renders the validated original and an editable formatted copy using
React text and textarea controls. The selected mode comes from the session.
Clear and leaving Home remove the review. Cancellation stops the active
request or formatting worker and rejects stale output. No retry cache,
history, file export, clipboard, external insertion or automatic sending.

### Native boundary and memory

The source candidate and gates are documented in [WHISPER_SETUP.md](WHISPER_SETUP.md).
The dormant verifier checks canonical directories, exact file inventory,
regular single-link files, sizes, file identity and SHA-256. An empty approval
list cannot launch anything. Do not treat these checks as proof of loader
containment or Windows compatibility.

The planned CLI consumes [binary stdin](https://github.com/ggml-org/whisper.cpp/blob/b5907/examples/common-whisper.cpp#L87-L108).
Main converts normalized samples to one 16-bit little-endian WAV in memory
(44 + 2 × sample count bytes). A fixed local CLI receives separate arguments
for CPU-only execution, two threads, one pinned model, language, no timestamps,
no diagnostics on stdout, stdin input and a fixed non-dash output basename.
The [callback selection](https://github.com/ggml-org/whisper.cpp/blob/b5907/examples/cli/cli.cpp#L1059-L1071)
needs that basename to retain the segment printer. No output writer flag is
enabled. Confirm the binary creates no files before trusting this behavior.

The child uses hidden, shell-free private pipes. Stderr is drained and discarded.
Strict streaming UTF-8 rejects incomplete sequences. Cap stdout at 64,000
bytes and 16,000 UTF-16 units. Reject failed exits and empty text. Cancellation
and deadlines request child termination. The adapter stays busy until close.
This single-request CLI loads lazily and releases on exit, with no warm model
cache or configurable idle timer. Reuse would require a separate verified
resident protocol. A short-lived formatting worker applies the dictionary
once via the existing formatter, with a 10-second deadline. Text over the
formatter's 4,000-unit limit is retained verbatim with a warning.

## Manual verification in order

1. In a disposable Windows checkout with shortcuts off, run the documented
   test, build and static validation commands. When GUI testing is permitted,
   start the built app and inspect Home and AI Models. Expect engine unavailable,
   no Start dictation, no microphone prompt and no download. Check again must
   only refresh status. No absent resource should change preferences.
2. Stop at the [download and execution gates](WHISPER_SETUP.md). After approved
   acquisition check the exact bytes, hashes, signatures, DLL inventory,
   minimum ISA, dependencies and process isolation. Obtain separate explicit
   execution approval before any native run.
3. After that approval only, test offline with synthetic 16 kHz mono silence,
   tones and nonpersonal synthetic speech of 3, 5, 10 and 30 seconds. Capture
   startup, total time, CPU, peak working set and release after exit. Separate
   the first cold start from 30 repeated process launches per size. Report
   median and p95, including model loading each time. Verify Windows UTF-8,
   stderr separation, no file or network activity, no transcript logs, and
   no orphan child after cancellation, timeout or crash.
4. With additional live microphone authorization only, choose Natural, Clean
   and Developer in turn. Start dictation on Home, verify the widget, stop,
   review both texts, edit, clear and leave Home. Test silence, unplug,
   cancellation, duplicate start, screen lock, 90-second limit and retry.
   Check that tests and shortcuts still discard. Evaluate English, Hindi and
   Hinglish with bilingual review of script, names, numbers and negations.
   Do not claim reliable Roman Hinglish or quality without evidence.
