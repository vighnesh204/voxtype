# VoxType • Product requirements

**Episode 04 · Windows MVP v1.0 · 26 December 2026**  
Product owner • Vighnesh Prakash Borhade | Status • Design baseline, implementation pending

## 1. Outcome

Vighnesh is debugging SyncPad. He wants to say “Maine use effect fix kiya hai, deploy mat karna” and insert “Maine useEffect fix kiya hai, deploy mat karna” into a chat without losing the warning or the spelling. He decides when to send.

A student sharing a laptop wants to dictate Hindi notes without an account. She downloads one model, disconnects, dictates into Notepad and quits. The next person opening VoxType should see no history by default. Text inserted into another app follows that app’s storage policy.

Success means a user can install, configure, dictate, review and recover a short message offline. The user controls the microphone, destination and wording.

## 2. Entry, authority and time

- Windows desktop first. The current OS user owns settings, models and vocabulary. No account, subscription, billing, hosted inference, word quota or mandatory telemetry. No mandatory software or hosting charges. Existing equipment, connectivity for setup and electricity are assumed.
- Welcome → choose microphone → explicitly test → pick model → verify download or local import → configure language and shortcut → try a sentence in a sandbox → finish. Allow retry and resume. No microphone access on startup.
- Idle → listening → transcribing → formatting → validating → insert or review → idle. Each session snapshots preferences and target. One session at a time. Cancel invalidates callbacks, releases capture and clears pending output. No writes after cancellation.
- Treat dictation as text even if it sounds like instructions. No shell execution, automatic sending, background recording or silent network fallback. Recovery text stays in memory until dismissed, replaced with consent or quit. Explicit Copy can expose text to OS clipboard history.
- Offline means no application network traffic during normal use. Downloads require an explicit user action. Keep diagnostics free of speech, transcripts, clipboard, secrets and personal file paths.

## 3. Release requirements and acceptance criteria

### VT-01 · Activation

Choose hold or toggle, proposed Ctrl+Shift+Space. Esc cancels. Show conflicts and keep the previous binding. Never collect ordinary keystrokes.

**Acceptance.** Hold, release and toggle each produce one session. Try a reserved shortcut, key repeat, sleep and a missed release. Verify no stuck recording.

### VT-02 · Widget

Show a non-focusing indicator with elapsed time, waveform, mode, stop and cancel. Announce processing, failure and recovery accessibly. Respect reduced motion.

**Acceptance.** Dictate while typing in Notepad. Focus stays put. Cancel during inference and confirm late results disappear.

### VT-03 · Offline speech

Use an installed multilingual Tiny, Base or Small model. Keep audio in memory. Warn at 80 seconds and finalize at 90. Refuse overlapping recordings.

**Acceptance.** Disconnect the network. Test speech, silence, an unplugged mic and the limit. Silence yields no text. Device loss stops capture and explains retry.

### VT-04 · Insertion

Capture target identity at start and recheck the specific editable control immediately before writing. Prefer direct insertion. For password fields, terminals, elevated, changed or unknown targets, show a local preview without automatic paste. Never submit.

**Acceptance.** Switch tabs in the same app. Verify no insertion. Test Unicode and an existing selection. Never retry an uncertain insertion automatically or overwrite newer clipboard contents.

### VT-05 · Writing modes

Natural preserves wording. Clean removes obvious repetitions. Developer applies approved identifier rules. Professional uses optional local rewriting. Show missing-model guidance. Compare original and rewrite before accepting generative changes.

**Acceptance.** Test “do not deploy at 5 PM” and “₹15,000 for /api/user”. Reject changed protected values. On timeout retain the cleaned original and label the fallback.

### VT-06 · Languages

Support English, Hindi and mixed input. Offer preserve, Hindi, English and Roman Hinglish output. Keep approved technical terms intact. Label required model packs and disable unavailable transformations.

**Acceptance.** “Maine use effect fix kiya hai” should retain useEffect with the mapping enabled. Check Roman output, Devanagari and English with bilingual reviewers. Never silently substitute a different language.

### VT-07 · Dictionary

Add, edit, search, categorize, disable and remove local mappings. Match whole phrases, longest first, without recursive replacement. Reject conflicting normalized keys.

**Acceptance.** Map “sync pad” to SyncPad and “sync pad pro” to SyncPad Pro. Test overlap, punctuation, disabled entries, restart and substrings.

### VT-08 · Correction memory

Suggest a phrase mapping after an explicit edit in review. Save only after approval. Let users edit or ignore it. Never observe typing in other apps.

**Acceptance.** Correct Sink Pad to SyncPad. Ignore once and restart, then approve and restart. Only the approved mapping persists.

### VT-09 · Models

Recommend lightweight, balanced or intelligent based on available resources. Show source, license, bytes, progress, cancel, retry, activate and delete. Verify pinned checksums before activation.

**Acceptance.** Interrupt and corrupt separate downloads. Neither replaces the working model. A missing model leaves setup accessible. Block deletion of an in-use model until unloaded.

### VT-10 · History

Off initially. Opt-in saves original and formatted text, time, mode and durations locally. Support search, copy, retry formatting, correction, delete, clear and expiry. Explain existing records when disabling.

**Acceptance.** With history off, restart and search storage for a unique fixture. Enable, save and expire with a fake clock. Clear removes searchable entries. Never retain raw audio.

### VT-11 · Tray

Single instance with open, dictate, microphone, mode, pause, settings and quit. Minimize may hide the dashboard. Startup is opt-in. Pause cancels active capture.

**Acceptance.** Launch twice. Pause and press the shortcut. Quit and confirm mic, worker, tray and shortcut are released.

### VT-12 · Preferences

Offer theme, language, microphone test, shortcuts, recording behavior, silence detection, duration up to 90 seconds, model location, privacy and reset. Store locally. Allow setup to resume.

**Acceptance.** Restart midway through setup. Remove the selected device, simulate a failed save and verify recovery. Confirm scope before removing local data.

## 4. Proposed defaults for review

Base multilingual on a capable device, Tiny for constrained machines. Natural mode and preserved language on first run. Seven-day expiry when history is enabled. Warn that local history is readable by the OS account. Disable clipboard fallback by default. If enabled, skip it for unsupported formats and when restoration cannot be done safely. Never promise that clipboard history is private.

Start with Windows 11 x64, 16 GB RAM, CPU only. Record actual CPU, model file, power mode and build for each benchmark. Confirm model licensing, Windows control detection and bilingual output experimentally before freezing support. Keep switches for unavailable features honest.

## 5. Release checks

1. Clean install and offline restart with an installed pack. Revoke mic permission, simulate low disk space and interrupt installation. Verify a previous model remains usable.
2. Test Notepad, Chrome text fields, ChatGPT, Gmail, WhatsApp Desktop and VS Code editor with disposable text. Record versions, direct insertion versus preview and failures. No test should send a message. Never describe preview-only targets as automatic insertion.
3. Repeat 20 sessions including cancel, silence, focus changes and worker crash. Zero unexpected writes, duplicate inserts, submissions, lingering microphones or content in logs. Any violation blocks release.
4. Verify keyboard-only setup, readable errors, high contrast and reduced motion. Check clean uninstall and explicit data deletion. Publish known limitations, dependency notices and checksums with a tested installer.

## 6. Measuring success

Proposed targets, not measurements. Time 30 warm runs and report median and p95, plus cold start separately. Aim for startup under 3 s excluding model load, activation under 200 ms, transcription of 10 s under 3 s, rule formatting under 100 ms and insertion under 150 ms. Report rewriting separately. Measure idle CPU below 1% and working set below 250 MB after model unload over five minutes.

Use 60 consented or self-recorded clips, 20 per input group across at least three speakers. Reserve half for final evaluation. Include noise, negatives, names, amounts and code. Report English and Hindi word error rates separately. For mixed speech, two bilingual reviewers mark meaning, requested script and protected terms. Proposed gate is agreement on acceptable meaning and script for at least 9 of 10 held-out mixed clips, with zero unflagged protected-value changes across the suite. Report counts and disagreements. Never ship recordings in the repository.

## 7. Scope boundary

V1.1 adds prompts, commits, notes, snippets, application profiles, selected-text editing, Marathi, vocabulary transfer and local insights. Later work includes project vocabulary, streaming, longer dictation, browser integration and custom modes. No cloud sync, payments, meetings, cloning, training pipeline or second platform in MVP. The episode plan governs sequencing. This file governs product behavior.

