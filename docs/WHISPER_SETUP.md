# VoxType offline speech compatibility and safety review

Episode 13B Part 1 · 27 December 2026 · Windows x64 · Research only

## Decision

**CONDITIONAL GO for further verification. Keep inference disabled.** The smallest
candidate worth evaluating first is the upstream Windows CPU build of whisper.cpp
with **one multilingual Tiny Q5_1 model** and two compute threads. Its combined
transfer is about **40 MB**. The DLL closure, runtime portability, reliable private
output and real resource use remain open. An exact archive byte count and an
approved artifact manifest are also missing. This report authorizes no acquisition,
installation, execution or release.

| Label | Meaning |
| --- | --- |
| VERIFIED | Directly observed in this checkout or in linked public metadata or source. Source inspection establishes code behavior, never binary identity or a successful run. |
| PROPOSED | A design or acceptance criterion for later evaluation |
| ESTIMATED | A planning calculation with stated inputs, subject to measurement |
| UNVERIFIED | Evidence missing, inaccessible or dependent on actual hardware or files |
| INCOMPATIBLE | Conflicts with a stated constraint for the indicated use |

The 165-test result in [the progress log](../EPISODES.md#progress-log) belongs
to Episode 13A. This review used read-only project inspection and public
documentation, source views and metadata. No tests, builds, hardware probes,
downloads of AI resources, extraction, Electron sessions or inference took place.

## Hardware and support boundary

| Profile | Assessment and proposed starting point |
| --- | --- |
| Development | User-reported Windows x64, i7-4770TE, 16 GB, SATA SSD, integrated graphics. [Intel specifications](https://www.intel.com/content/www/us/en/products/sku/75610/intel-core-i74770te-processor-8m-cache-up-to-3-30-ghz/specifications.html) confirm Haswell, 4 cores, 8 threads, 2.30 GHz base and AVX2. A useful CPU-only reference. Its extra cores, memory and SSD can hide stalls that affect the target. |
| Primary minimum design target | **PROPOSED** supported Windows x64, roughly 2 GHz, two physical cores and four logical processors, 8 GB shared system RAM, integrated graphics, ordinary HDD or SSD. Prefer an AVX2-capable CPU for the first trial. Start at two threads, test one under contention. Include entry-level quad cores. No dedicated GPU. |
| Low memory | **UNVERIFIED** 4 GB total, dual core, shared graphics. Experimental only. Try Tiny Q5_1 with one or two threads, no preloading, immediate release and ample free memory. Skip inference under pressure. Do not promise concurrent browser or editor usability. |
| Non-AVX2 | **UNVERIFIED** evaluate the baseline x64, SSE4.2 and AVX paths separately from AVX2. Validate the OS, Electron and every native module before any support claim. Reject an incompatible binary before execution. |

The [PRD](../PRD.md) starts with Windows 11 x64 and 16 GB. The 8 GB target
extends the evaluation matrix. The reported Windows version was unspecified.
The fourth-generation i7 is absent from [Microsoft's Windows 11 24H2 Intel list](https://learn.microsoft.com/en-us/windows-hardware/design/minimum/supported/windows-11-24h2-supported-intel-processors).
CPU instruction support alone cannot certify Windows eligibility. Require a
supported OS and Electron combination and keep system protections intact.

## Current architecture audit · VERIFIED

| Repository evidence | Implication for a lightweight integration |
| --- | --- |
| [Manifest](../package.json), [desktop config](../desktop/config.cjs), [release guide](RELEASE.md) | React and React DOM with Electron 45.8.2 and Vite 8.4.6 in development, one npm lockfile, no inference library. The multi-process shell already consumes memory. Packaged storage is deferred and packaged launch is blocked. |
| [Capture buffer](../src/core/audio/buffer.js), [analysis](../src/core/audio/analysis.js), [worklet](../src/renderer/audio/capture.worklet.js), [service](../src/renderer/features/microphone/microphoneService.js) | Mono Float32 at 16 kHz, 80-second warning and 90-second ceiling. The worklet clears samples before posting a summary. The current service releases tracks and the audio graph. There is no production PCM handoff. |
| [Recording coordinator](../desktop/microphone.cjs), [widget](../desktop/widget/manager.cjs), [main](../desktop/main.cjs), [preload](../desktop/preload.cjs) | Retain foreground testing, separate per-run shortcut authorization, visible recording indicator and one capture. The widget receives timing, level, phase and result codes only. Sandboxing, isolation, local asset filtering, permission and navigation gates stay in place. |
| [Engine](../desktop/transcription/engine.cjs), [coordinator](../desktop/transcription/coordinator.cjs), [validation](../desktop/transcription/validation.cjs), [IPC](../desktop/transcription/ipc.cjs) | Production always reports unavailable. Only the trusted dashboard can request a status label with zero arguments. The internal coordinator accepts one increasing session at a time, transfers a bounded store, checks IDs, uses a 30-second default deadline and clears owned audio. Synchronous scans run on the caller's event loop. Aborting a JS request does not stop native work by itself. |
| [Catalog](../src/core/transcription/catalog.js), [features](../src/core/features.js), [storage](../desktop/preferences/storage.cjs), [validator](../scripts/validate-build.cjs) | Base remains the proposed catalog default. No quantization-specific identity, trusted digest or installed model exists. The lightweight trial needs a separate immutable artifact mapping. Keep resource pins out of preferences. Build validation covers source and renderer files and test markers, with no native verification. |

**PROPOSED** Bridge only a future explicitly authorized dictation session before
the worklet clears its buffer. Keep microphone tests on the discard path.
Coordinate the two existing busy states so a new recording cannot overlap
inference. Bind one use to the main-issued recording ID, invalidate on cancel,
lock, reload or exit, and keep heavy work off both UI and main event loops.
Measure actual copies across Electron. The coordinator's internal transfer says
nothing about end-to-end zero-copy transport. The existing short capture
finalization watchdog must finish independently of a longer speech deadline.
See [the handoff contract](SPEECH_RECOGNITION.md).

## Engine comparison

**PROPOSED** Evaluate A first. B and C have plausible offline designs but no
approved self-contained local package in this review. Reject any route that
requires an installer, compiler setup, credentials, fees, a server or broader
renderer privileges.

| Question | A · native whisper.cpp CPU | B · project-local Whisper WebAssembly | C · ONNX Runtime Web CPU/WASM with multilingual Whisper |
| --- | --- | --- | --- |
| Locality and cost | MIT core and weights, public ZIP and weights. No runtime account or network. | Same core and weights. Requires trusted prebuilt JS, WASM and workers. No inherent runtime login or fee. | MIT runtime. Separate ONNX conversion, tokenizer, config and decoder needed. Only fully audited local assets qualify. |
| Installation and footprint | ZIP listed at 7.81 MB. Shared DLLs and CPU plugins. Extracted bytes and clean-machine prerequisites unknown. | No native installer for a complete bundle. No verified portable release size. Local Emscripten compilation is outside scope. | Additional JS, WASM, graph files and preprocessing. No approved bundle size or installation route. Existing GGML files cannot be reused. |
| Model transfer | Tiny Q5_1 approximately 32.15 MB. | Same model bytes only if the particular build supports that quantization. | Model bytes unknown. Different graph precisions and decoder layouts need a separate manifest. |
| Older x64 | Source includes baseline, AVX and AVX2 variants. Check dispatch and dependencies on each CPU. | Example uses 128-bit WASM SIMD. Chromium support, instruction lowering and worker isolation must be checked on both CPU classes. | Depends on selected WASM SIMD build and Chromium. AVX2 is no universal prerequisite or performance guarantee. |
| CPU and RAM | Two threads initially. Native reference memory below. 8 GB plausible, 4 GB experimental. | Linear memory, model staging and JS copies may overlap. Threaded builds need isolation. 8 GB unmeasured, 4 GB high risk. | Encoder, decoder, intermediate tensors and caches add pressure. Single-thread mode available. 8 GB unmeasured, 4 GB high risk. |
| Languages | Multilingual English and Hindi candidates. Mixed speech requires evaluation. | Same language potential if model and decoder match. | Only a verified multilingual export with the correct tokenizer and language prompts qualifies. Mixed speech unverified. |
| Input and result | WAV over stdin is supported in source. Direct floats and segments via library. Windows output caveat below. | JS audio can enter WASM memory. Verify copying, result isolation and cancellation. | Local tensors can carry features. Implement and verify preprocessing, decoding, token mapping and output limits. |
| Startup and cleanup | Per-process load for CLI. Supervised reusable context would permit timed unload. | Compile or instantiate worker, load model, free context and terminate worker. | Initialize runtime and sessions, release tensors, caches, sessions and worker. |
| Electron, privacy and maintenance | Conditional fit in a supervised child. Native code and DLL search are the main trust risks. | Existing file-based CSP and asset filter do not authorize a WASM pipeline. No server or security relaxation. Audit glue, caching and worker isolation. | Same isolation concerns plus remote defaults, caching, graph operators and version pairing. Highest integration surface here. |
| Distribution decision | **CONDITIONAL GO** for artifact review only. | **UNVERIFIED** fallback if a suitable local build is independently pinned. | **UNVERIFIED** excluded from MVP selection. No complete package verified against every requirement. |

Evidence for B comes from the upstream [browser example](https://github.com/ggml-org/whisper.cpp/tree/master/examples/whisper.wasm),
[JS binding source](https://github.com/ggml-org/whisper.cpp/blob/master/examples/whisper.wasm/emscripten.cpp)
and [Emscripten threading requirements](https://emscripten.org/docs/porting/pthreads.html).
The example tracks upstream development. It establishes feasibility only.
Browser pthreads require shared memory and cross-origin isolation. Do not
assume those work with this app's local documents.

For C see [Microsoft's deployment guide](https://onnxruntime.ai/docs/tutorials/web/deploy.html),
[thread, worker and path controls](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html),
[ONNX Runtime license](https://github.com/microsoft/onnxruntime/blob/main/LICENSE)
and [Transformers.js environment settings](https://huggingface.co/docs/transformers.js/en/api/env).
If reconsidered, require preverified bundled files, disable remote fetching
and check all caches. No CDN, local HTTP listener or community executable
is part of this recommendation.

## Native candidate and release evidence

**VERIFIED** The [upstream release list](https://github.com/ggml-org/whisper.cpp/releases)
and [latest release metadata](https://api.github.com/repos/ggml-org/whisper.cpp/releases/latest)
identified v1.9.6, published 23 November 2026, with no attached binary in
the returned asset list. The checked [v1.9.3](https://github.com/ggml-org/whisper.cpp/releases/expanded_assets/v1.9.3),
[v1.9.4](https://github.com/ggml-org/whisper.cpp/releases/expanded_assets/v1.9.4)
and [v1.9.5](https://github.com/ggml-org/whisper.cpp/releases/expanded_assets/v1.9.5)
listings also showed no matching Windows ZIP. Recheck this before acquisition.

| Candidate field | Evidence |
| --- | --- |
| Release | [ggml-org/whisper.cpp v1.9.2](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.2), 4 August 2026, displayed commit prefix `306c88f`. Older stable-tag candidate only. |
| Exact asset | [Official v1.9.2 asset list](https://github.com/ggml-org/whisper.cpp/releases/expanded_assets/v1.9.2) → `whisper-bin-x64.zip`. Standard x64 CPU configuration. Exclude Win32, BLAS and cuBLAS variants. |
| Published size | **VERIFIED** 7.81 MB displayed. **UNVERIFIED** exact archive bytes. The release-specific API response was inaccessible in this review. Never use rounded MB as the integrity check. |
| Published SHA-256 | `49dcc16de826f20bd53d44f947a1ae49dfa81f86cad67a64d80820cb192d674a` |
| Local identity and safety | **UNVERIFIED** no archive bytes, signatures, import tables or installed footprint inspected. Review intervening fixes and [upstream advisories](https://github.com/ggml-org/whisper.cpp/security/advisories) before pinning. A newer acceptable build requires its own review. |

### CPU dispatch and dependencies

The tagged [Windows build recipe](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/.github/workflows/release.yml#L128-L214)
enables shared libraries, disables native-only tuning and enables loadable
backends and all CPU variants on x64. The [CPU variants](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/ggml/src/CMakeLists.txt#L347-L359)
include baseline x64, SSE4.2, Sandy Bridge with AVX and Haswell with
SSE4.2, AVX, F16C, FMA, AVX2 and BMI2. This makes older CPUs worth testing.
The effective minimum instruction set of the shipped executable and DLLs
is **UNVERIFIED**. Model precision alone cannot establish CPU compatibility.

The workflow packages the Release output, references `whisper.dll`,
`ggml.dll`, `ggml-base.dll` and CPU backend artifacts, and copies
`SDL2.dll` from SDL 2.28.5. The [CLI target](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/CMakeLists.txt)
is `whisper-cli`. SDL staging does not establish a CLI dependency.
[OpenMP is an option](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/ggml/CMakeLists.txt#L225)
with [conditional linking](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/ggml/src/ggml-cpu/CMakeLists.txt#L69-L71).
The actual CPU DLL names, MSVC C/C++ runtime, OpenMP runtime and transitive
dependencies must be established from the specific binary set. No Windows
runtime installer, administrator action or DLL mirror is an acceptable fix.
If a mandatory library is absent and no licensed, verified app-local solution
exists, **reject this build**. See [Microsoft's dependency guidance](https://learn.microsoft.com/en-us/cpp/windows/determining-which-dlls-to-redistribute).

**Critical loader constraint.** The [CLI initializes backend discovery](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L907).
The [backend registry](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/ggml/src/ggml-backend-reg.cpp#L445-L554)
can search the executable and working directories and load a path supplied
by `GGML_BACKEND_PATH`. Restrict the future child to a verified directory,
reject unapproved plugins, prevent inherited loader overrides and verify the
actual loaded module set. Never change the machine or user's environment.
A full path to the EXE alone is insufficient. Follow [Windows DLL security guidance](https://learn.microsoft.com/en-us/windows/win32/dlls/dynamic-link-library-security).
Block execution if app-local containment cannot be enforced.

## Model inventory and profile choices

**VERIFIED published metadata** from [the upstream-linked conversion repository](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/models/README.md)
and its [Hub file metadata with LFS hashes](https://huggingface.co/api/models/ggerganov/whisper.cpp?blobs=true).
The snapshot returned revision `5359861c739e955e79d9a303bcbc70fb988958b1`,
public, ungated and tagged MIT. All links below are file information pages.
The sizes are bytes and the digests are the reported file SHA-256 values,
distinct from Git blob IDs, revision IDs and shorter hashes in upstream
tables. No local file was hashed.

| Upstream ID | Exact filename at that revision | Bytes | Published SHA-256 |
| --- | --- | ---: | --- |
| `tiny-q5_1` | [ggml-tiny-q5_1.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny-q5_1.bin) | 32,152,673 | `818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7` |
| `small` | [ggml-small.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.bin) | 487,601,967 | `1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b` |
| `tiny-q8_0` | [ggml-tiny-q8_0.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny-q8_0.bin) | 43,537,433 | `c2085835d3f50733e2ff6e4b41ae8a2b8d8110461e18821b09a15c40c42d1cca` |
| `base` | [ggml-base.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin) | 147,951,465 | `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe` |
| `base-q5_1` | [ggml-base-q5_1.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base-q5_1.bin) | 59,707,625 | `422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898` |
| `base-q8_0` | [ggml-base-q8_0.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base-q8_0.bin) | 81,768,585 | `c577b9a86e7e048a0b7eada054f4dd79a56bbfa911fbdacf900ac5b567cbb7d9` |
| `tiny` | [ggml-tiny.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.bin) | 77,691,713 | `be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21` |

All seven are multilingual GGML candidates for the same CPU engine. The
[tagged upstream selector](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/models/download-ggml-model.sh#L32-L46)
lists Tiny and Base Q5_1 and Q8_0. Unsuffixed entries are standard conversions.
No separate quantizer, Python, FFmpeg or GPU package is proposed. Actual
loading on this particular Windows build is **UNVERIFIED** for every file.
The [Whisper language table](https://github.com/openai/whisper/blob/main/whisper/tokenizer.py)
includes English, Hindi and Marathi. Code-switching quality, preservation of
technical terms and output script need bilingual review. Hinglish is a
VoxType preference without a verified engine language code. Exclude all
English-only `.en` variants.

| Profile | First candidate to evaluate | Reason and trade-off |
| --- | --- | --- |
| Lightweight, 4–8 GB | **Tiny Q5_1** | Smallest listed payload. Test recognition loss and CPU unpacking cost first. Four GB stays experimental. |
| Balanced, 8 GB | **Base Q5_1** | Keeps weights below 100 MB while evaluating a larger model. More work and higher memory risk than Tiny. |
| Accuracy evaluation, capable 16 GB or above | **Small standard** | Compare against Base only if language quality justifies a much larger working set and longer loading. No accuracy gain promised. |

**PROPOSED MVP trial** Start with Tiny Q5_1 alone. This prioritizes the
lower-end target over the 13A Base default. Avoid a multi-model bundle.
[Upstream quantization notes](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/README.md#quantization)
support smaller weights and possible hardware-dependent efficiencies.
Q5_1 reduces Tiny file bytes by about 59% and Base by about 60%. Q8_0
uses more space and is a possible intermediate precision check. Compare
standard weights only if accuracy, language or speed gates fail. Lower
precision can change recognition and can cost CPU time on older kernels.
A smaller weight file does not scale activations, caches or latency proportionally.

## Resource estimates and scheduling

**ESTIMATED** Tiny Q5_1 plus the displayed archive is about **40 MB**
(32.153 MB plus approximately 7.81 MB, allowing for display-unit rounding).
Base Q5_1 plus the same archive is about 68 MB. These exclude Electron,
existing dependencies, unpacked DLLs and staging. The initial model meets
the 100 MB preference. Both transfers fit the 200 MB goal. Extracted and
peak staging footprints still require separate checks.

[Upstream memory figures](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/README.md#memory-usage)
are approximately 273, 388 and 852 MB for Tiny, Base and Small. They are
family references with no VoxType Windows peak guarantee. For planning,
compare zero resident savings with a full one-for-one saving of the
published weight byte difference. Add a **hypothetical 50 MB** for process,
transport and other overhead and **250 MB** for the rest of the active
Electron app. The latter is a sensitivity assumption inspired by the PRD
idle goal. Active Electron memory is unknown. Rounded decimal MB below
are planning scenarios. Actual peaks may exceed both endpoints.

| Candidate | Engine scenario MB | Additional AI including allowance MB | Whole app scenario MB |
| --- | ---: | ---: | ---: |
| Tiny standard | 273 | 323 | 573 |
| Tiny Q5_1 | 227–273 | 277–323 | 527–573 |
| Tiny Q8_0 | 239–273 | 289–323 | 539–573 |
| Base standard | 388 | 438 | 688 |
| Base Q5_1 | 300–388 | 350–438 | 600–688 |
| Base Q8_0 | 322–388 | 372–438 | 622–688 |
| Small standard | 852 | 902 | 1,152 |

For example, if the shell actually uses 400 MB, add 150 MB to every total.
Tiny Q5_1 could then reach 723 MB. The sub-400 MB AI and sub-700 MB total
goals are plausible for Tiny, less certain for Base and implausible for
Small under these assumptions. Measure peak private working set and commit
across the whole process tree, including the widget. Monitor paging and
available system memory alongside browsers and VS Code.

| Loading policy | Benefit | Cost and decision |
| --- | --- | --- |
| Per request | Frees the process and weights on exit. Simple cancellation boundary. | Cold disk load each time, especially costly on HDD. First CLI trial and pressure fallback. |
| Persistent local engine | Avoids repeated loading. | Retains memory between dictations. Reject an always-running worker for this target. |
| On demand with idle unload | Reuse one verified context during short bursts, then release it. | **PROPOSED** preferred long term if a reusable interface is approved. Start with a tunable 30-second idle interval and measure. A one-shot CLI cannot retain the model just by keeping its parent alive. |

Start with **2** compute threads and one inference processor,
then compare **1, 2 and 4**. Use 2–4 on balanced hardware only when interaction
latency permits. Do not occupy all logical processors by default. On memory
pressure decline work, unload immediately, release owned buffers and offer
a manual retry. No preload at startup, background polling or hidden retries.
Aim for zero AI work while disabled and near-zero AI idle CPU after unload.

## In-memory audio and output compatibility

**VERIFIED in v1.9.2 source only.** References are the [CLI option parser](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L144-L218),
[stdin decoder](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/common-whisper.cpp#L70-L110),
[output factory](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L1036-L1088),
[segment printer](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L349-L427),
[processing and file writers](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L1122-L1252)
and [library API](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/include/whisper.h#L506-L583).

| Capability | Finding and consequence |
| --- | --- |
| Standard input | The `--file` input sentinel `-` is exempt from the [file check](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/examples/cli/cli.cpp#L948-L954). Windows switches stdin to binary. The reader buffers until EOF and decodes in memory. Supply exactly one bounded clip and close the input pipe. This is batch processing. |
| WAV and raw PCM | WAV is a listed format. Headerless Float32 stdin has no verified raw mode in this path. **INCOMPATIBLE** with a design that writes bare samples to the stock CLI. The library's `whisper_full` takes float samples and a count directly. |
| In-memory WAV option | **PROPOSED** encode mono signed 16-bit little-endian PCM in JS, 16,000 Hz, block alignment 2, 32,000 bytes/s. Clamp, scale and saturate finite samples. Emit a 44-byte RIFF/WAVE header using the known sample count and stream bounded chunks under backpressure. Maximum 2,880,044 bytes versus 5,760,000 bytes of source floats. Budget for decoder copies and verify precision loss. No filesystem, temporary WAV or FFmpeg. |
| Plain stdout | The ordinary callback writes and flushes text. However, with stdin and no explicit output base the factory inherits `-` and disables that callback. **UNVERIFIED** private redirected text. A later synthetic probe could evaluate a fixed non-dash internal output base with every file writer disabled. Confirm no file writes or unexpected console output. Do not rely on the default stdin path. |
| Structured output | `--output-json` selects a writer. A normal output base creates a file. With `--output-file -` the Windows branch opens `CON`. That is a console device, distinct from an inherited pipe. **INCOMPATIBLE** as a guaranteed private JSON pipe. See [Windows console handles](https://learn.microsoft.com/en-us/windows/console/console-handles). Never fall back to transcript files. |
| Language and CPU | `--language auto` requests detection during recognition. `--detect-language` exits after detection. Test `hi` and `en` separately, and automatic mode for mixed speech. `--threads`, `--processors`, `--no-gpu`, `--no-timestamps` and `--no-prints` exist. Suppressed diagnostics alone cannot guarantee clean output. |
| Structured alternative | **PROPOSED** a verified prebuilt local helper using the library's float input, language ID, segment text and timing accessors with bounded private pipes. Prefer it if the CLI cannot meet the output gate. No suitable helper has been verified. Requiring a new compiler or untrusted wrapper would disqualify this route. |
| Errors and offline operation | The source supports local model and audio input. Model or processing failures can return nonzero, while a read failure can continue to a final zero exit. Require a positive completion protocol, valid UTF-8 and bounded results. Distinguish silence from missing output. Validate offline behavior and absence of file writes on the actual executable. |
| Abort and timeout | The library offers abort callbacks. The CLI's example flags stay false. No verified CLI deadline or external cooperative cancellation protocol. Enforce a parent deadline, invalidate both IDs immediately, close pipes, stop the owned child tree and wait for exit. The existing 30-second limit may expire on long clips and slow CPUs. Measure before changing it. |

Use a supervised asynchronous child and bounded streams if approved.
See [Node child processes](https://nodejs.org/api/child_process.html)
and [Windows process groups using job objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects).
Tree termination needs separate verification with existing tools. Avoid
shells, response files, console exposure and arbitrary arguments. Cap bytes
before decoding, drain diagnostics without logging content, reject unexpected
fields and bind output to the active request. Preserve the existing text,
timestamp and segment limits. Keep display as escaped text. No clipboard,
automatic insertion, telemetry, audio history, transcripts on disk or
network fallback. If no private channel passes, keep transcription disabled.

## Financial, credential and licensing audit

**VERIFIED public terms and metadata** for the named upstream components.
**UNVERIFIED** actual anonymous delivery of these pinned bytes and the full
binary dependency license inventory. No acquisition was attempted.

| Component | Acquisition and use | Credentials, billing and quotas | Tooling, offline use and redistribution |
| --- | --- | --- | --- |
| whisper.cpp CPU candidate | Public GitHub release. MIT permits royalty-free local use. | Public assets support anonymous access. No app login, API key, card, cloud plan, subscription or metered local inference. | A complete prebuilt chain should need no developer tooling or installer. Verify this first. Preserve MIT copyright and permission notices and review bundled components. |
| All listed multilingual GGML weights | Public ungated Hub metadata, MIT tag, upstream Whisper weights under MIT. No fee for local inference. | No mandatory account, token, API key, card, paid license or cloud quota for offline use. Anonymous hosting limits can affect setup. | Use one verified local file without conversion tools or system installation. Preserve upstream notices, provenance, conversion terms and license with any redistribution. |
| SDL and native dependencies | SDL uses permissive terms. MSVC, OpenMP and other actual dependencies remain **UNVERIFIED**. | Reject any dependency that requires payment, credentials or online activation. | Remove unused components only after dependency review. Preserve applicable notices, mark altered SDL sources and establish redistribution rights independently. No assumed right to copy Microsoft DLLs. |
| Existing Electron, React, Node and build tools | Existing project tooling and lockfile only. No additional purchase planned. | Application users need no ChatGPT, Codex, GitHub, Hugging Face or development account. | Audit locked versions, third-party notices and Electron distribution obligations separately before release. No paid installer or hosting dependency. |

Sources include the [whisper.cpp license](https://github.com/ggml-org/whisper.cpp/blob/v1.9.2/LICENSE),
[OpenAI Whisper weight license](https://github.com/openai/whisper#license),
[model repository](https://huggingface.co/ggerganov/whisper.cpp),
[SDL terms](https://github.com/libsdl-org/SDL/blob/release-2.28.5/LICENSE.txt),
[GitHub public release access](https://docs.github.com/en/rest/releases/assets#get-a-release-asset)
and [Hub anonymous rate limits](https://huggingface.co/docs/hub/en/rate-limits).
Hosting limits can change. Stop or defer setup on access restrictions.
Never use a paid fallback or collect credentials.

**PROPOSED mandatory additional software expenditure ₹0.** Existing Plus
and Codex allowances cover development access only. They confer no assumed
API entitlement. No tokens, cookies or account access belong in VoxType.
Stop when included allowances are exhausted. A future standalone app must
run offline without VS Code or either subscription. Hardware ownership,
electricity and internet data for acquisition remain real user costs.

## Resource layout, trust and removal

**VERIFIED** the [root ignore rule](../.gitignore) covers
`/.voxtype-runtime/`. Git ignore reduces accidental commits. It provides no trust guarantee. The [engine module](../desktop/transcription/engine.cjs)
already derives these conceptual locations relative to the project.

```text
.voxtype-runtime/
  whisper/
    bin/       approved executable and required local DLLs only
    models/    one selected verified multilingual artifact
```

**PROPOSED future checks in order**

1. **Establish authenticity.** Identify the upstream owner, exact stable
   release, full tag commit, model revision, provenance of the conversion
   and distribution permissions. Check signatures or attestations if
   available and corroborate the manifest through a separately trusted
   channel. Review later fixes. Abort if trust cannot be established.
2. **Establish integrity.** Pin exact bytes and SHA-256 for the archive,
   model and each approved extracted executable and DLL. Compare actual
   bytes to the reviewed manifest before activation and recheck before
   launch. A matching digest proves equality to the referenced bytes.
   A compromised publisher or manifest can supply a matching bad digest.
3. Require explicit approval for each future acquisition. Stage only
   inside the approved project runtime root. No automatic updates, silent
   downloads, discovery in other folders or fallback to PATH, AppData,
   Program Files, global npm, an external temp directory or Windows folders.
4. Inspect the archive inventory before extraction. Bound entry counts,
   expanded bytes and compression ratios. Reject absolute, drive, UNC,
   traversal and alternate-stream names, reserved devices, case collisions,
   duplicate destinations, nested archives and unexpected executables.
   Allow only reviewed entries. If using selective extraction, exclude
   documented extras and never unpack them as runnable tools.
5. Reject symlinks, hard links, junctions and other reparse points throughout
   the path. Resolve canonical parents and destinations against the trusted
   root before and after extraction. Create files exclusively, prevent
   replacement races, review writable permissions and promote only a
   complete verified set. Preserve the previous working set on failure.
6. Check machine type, CPU features, imports, delayed loads, plugin
   selection and local DLL identities. Require a normal-user clean Windows
   smoke check with no extra system runtime. Never loosen Windows controls.
   No user-supplied path, model name, argument or transcript can select
   executable code. Disable the feature on any unexplained dependency.
7. Before distribution, consider a relocatable folder with reviewed Electron
   files, notices and a separable approved AI resource folder. Keep binaries
   outside renderer assets and archive packaging. Verify relocation,
   writable storage, clean startup and offline use. Packaging stays deferred.

**Removal plan.** Quit VoxType, confirm the owned worker has exited and
resources are closed, verify the canonical project-local folder and remove
only its approved AI files or dedicated runtime tree after user confirmation.
Preserve preferences and unrelated data. Reopening should report unavailable.
No service, uninstall entry or system uninstaller should be required.
After verified activation, discard staging duplicates within the same root.
The no-persistence policy governs application-controlled audio and text.
Windows paging, crash dumps and ordinary OS, Electron or editor caches are
outside a guarantee of complete physical erasure.

## Verification gates

### Episode 13B Part 2 · CONDITIONAL GO for verification only

First obtain exact official archive metadata and resolve the version,
provenance and licensing questions. Prepare a reviewed resource manifest
before any separately authorized acquisition. Inspect approved artifacts
without execution before considering a synthetic isolated transport check.
Require proof of anonymous access, complete local DLLs, safe loader paths,
CPU dispatch, standard-user operation and private in-memory output. Never
promote the stock Windows JSON console route. Failure of a mandatory
zero-cost, no-install or privacy gate means **NO-GO for that candidate**.
No execution decision has been made.

### Episode 13C · proposed benchmark plan

- Record supported Windows build, native build and hashes, CPU and features,
  physical and logical cores, RAM, storage, power mode and available memory.
  Separate the 16 GB development reference, 8 GB dual-core target and
  experimental 4 GB host. Include non-AVX2 hardware where supported.
- Start with one model. Compare 1, 2 and 4 threads, per-call versus warm
  reuse and unload delays, HDD versus SSD, battery impact and responsiveness
  while typing in VS Code with a browser open. Measure initialization,
  time to first result and wall time for short, 10-second and 90-second clips.
- Record cold results separately. Run 30 warm trials per chosen configuration
  and report median and p95. Check [PRD goals](../PRD.md#6-measuring-success)
  of startup under 3 seconds excluding load, activation under 200 ms and
  10 seconds of speech in under 3 seconds. Treat all as targets.
- Measure whole-process-tree peaks and incremental AI memory against the same
  session without AI. Include model loading, worklet, transfer and decoding.
  Check below 400 MB additional and 700 MB active for lightweight, then
  below 250 MB working set and 1% idle CPU over five minutes after unload.
  Record transfer, expanded and staging sizes separately. Test paging,
  allocation failure and peak memory on repeated cancellation.
- Repeat at least 20 sessions with silence, device loss, timeout, worker
  crash, suspend, cancel, late output and application quit. Confirm no
  lingering child, private log data, unwanted file writes or network calls.
  Test hidden-window Unicode pipes, EOF, invalid output and nonzero exits.
- Follow the PRD's 60 consented clips, at least three speakers and held-out
  half. Score English and Hindi separately. Have two bilingual reviewers
  assess mixed speech, script, technical names, amounts and negation.
  Check Marathi separately in its future episode. Keep user samples out of
  the repository. Do not infer accuracy from model size.
