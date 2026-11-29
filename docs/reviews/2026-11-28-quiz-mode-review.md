# Code Review — Mode 11: Quiz (`OperatingMode.Quiz = 11`)

**Date:** 2026-11-28 · **Author:** architect-reviewer (Mode 2 — Code Review / Audit) · **Scope:** Rust (`quiz_media`, `lib.rs`, `tauri.conf.json`, `Cargo.toml`), Swift/iOS (`QuizMediaSchemeHandler`, `QuizBundlePicker`, `ExternalDisplayManager+WebViewBridge`, `project.pbxproj`), and React/TypeScript (`modes/quiz/`, `components/modes/quiz/`, `components/QuizManager/`, `services/quiz*.ts`, `lib/quizHardwareSync.ts`, `lib/jsonValidators.ts`, `contexts/GameSessionContext.tsx`, `i18n/*/quiz.ts`, `test/quiz*.test.ts*`)
**Design & Spec References:** [`2026-11-28-quiz-mode-design.md`](2026-11-28-quiz-mode-design.md) · [`31-mode-quiz.md`](../en/features/31-mode-quiz.md) · [`checklist.md`](../../.agents/agents/architect-reviewer/checklist.md) · [`ui-component-gates.md`](../../.agents/rules/ui-component-gates.md)

## Verdict: REQUEST CHANGES

All automated builds, type checks, Rust checks/clippy (including `aarch64-apple-ios`), 173 Vitest tests, 7 Rust unit tests, all 12 UI ratchet gates, and memory-bank integrity checks pass cleanly, and the cross-tier contracts (`qhmedia://localhost/` dual-WebView protocol, Rust/Swift `@_cdecl` FFI signatures, `.qhquiz` ZIP security limits, Receiver Hub v2 LED choreography, and `MasterPause` freeze) are well structured. However, **4 Major** issues block approval prior to iPad hardware verification and close: (1) `QuizMediaPicker` awaits `pick_and_import_quiz_media` before clicking `<Input type="file">`, which drops WebKit user-gesture activation on iPadOS; (2) `QuizMediaPicker` retains stale `selectedKind`/`httpsUrl` state across slide switches; (3) `useQuizHardwareBridge`'s unmount `syncResetToStandby()` races concurrently with `useModeSwitch`'s `DedicatedPerTeam` LED sync; and (4) `host-app/e2e/quiz-mode.spec.ts` from the design plan is not yet implemented.

---

## Findings

| # | Severity | File:line | Issue | Recommended fix |
| :- | :--- | :--- | :--- | :--- |
| 1 | **major** | `host-app/src/components/QuizManager/QuizMediaPicker.tsx:74-88,107-113` | `handleTriggerUpload` calls `runNativePick()` whenever `isTauriRuntime()` is true, awaiting `invoke("pick_and_import_quiz_media", ...)` before falling back to `fileInputRef.current?.click()` on iOS (where Rust returns `Ok(None)`). In iPadOS `WKWebView`, awaiting Tauri IPC drops transient user-gesture activation, causing WebKit to silently block `<input type="file">`. | Read `const { isIos, isTauri } = usePlatform();` and trigger `fileInputRef.current?.click()` synchronously inside `handleTriggerUpload` whenever `!isTauri || isIos`, invoking `runNativePick()` only on desktop (`isTauri && !isIos`). |
| 2 | **major** | `host-app/src/components/QuizManager/QuizMediaPicker.tsx:51-56`, `host-app/src/components/QuizManager/SlideEditorForm.tsx:52,75,182`, `host-app/src/components/QuizManager/OptionBuilder.tsx:112` | `QuizMediaPicker` initializes `selectedKind` and `httpsUrl` with `useState` and never resets them when the parent switches slides or options (no `key` prop and no sync effect). Selecting a different slide in `SlideListPanel` leaves the prior slide's URL and media kind displayed. | Key `QuizMediaPicker` by slide/track/option identity (e.g., `key={`${slide.id}-media`}`, `key={`${slide.id}-reveal`}`, `key={`${opt.id}-image`}`) and/or sync local inputs when `asset?.id`/`asset?.url` changes. |
| 3 | **major** | `host-app/src/modes/quiz/useQuizHardwareBridge.ts:41-46`, `host-app/src/hooks/session/useModeSwitch.ts:72-78` | `useQuizHardwareBridge` runs an unawaited `controller.syncResetToStandby(stableReapplyStandby, false)` inside its `useEffect` unmount cleanup. When switching from `OperatingMode.Quiz` to a `DedicatedPerTeam` mode (e.g., `FirstWin`), `useModeSwitch` calls `setMode(newMode)` (unmounting `QuizAdminControls`) and runs `await syncHardwareOnModeSwitch(newMode)` (`restoreStandby` → `reapplyStandbyColors` → `setHexColor`), so the unawaited unmount cleanup races and can overwrite team LEDs back to standby colors (and also fires during React 19 `StrictMode` double-mount). | Remove `syncResetToStandby` from the unmount cleanup in `useQuizHardwareBridge` (since `useModeSwitch` owns mode-exit hardware restoration) and only call `controller.invalidateEpoch()` on unmount to cancel in-flight Quiz LED bursts. |
| 4 | **major** | `host-app/e2e/` | Missing `host-app/e2e/quiz-mode.spec.ts` specified in [`2026-11-28-quiz-mode-design.md`](2026-11-28-quiz-mode-design.md) (§1, §4 Phase 4) and [`ui-component-gates.md`](../../.agents/rules/ui-component-gates.md) (§B7). Existing `e2e/` contains only the 4 prior specs (`game-modes`, `projector-sync`, `shell-and-settings`, `teams-and-assignments`). | Add `host-app/e2e/quiz-mode.spec.ts` covering `BuzzerRun`, `Choice` (single, multi-select, `allowSingleCorrectWin`), `InfoSlide`, `MasterPause`, leaderboard/podium, `.qhquiz` browser round-trip, and `ProjectorApp` sync across `desktop` and `ipad`. |
| 5 | **minor** | `host-app/src/modes/quiz/useQuizRoundActions.ts:221-245,433-460`, `host-app/src/components/modes/quiz/QuizAdjudicationPanel.tsx:120-161` | (a) `reopenInput()` does not clear `lastWinningBoxIdRef.current` or `isLastSlideCorrect`, so if Team A misses (`Incorrect`), input is reopened, and the reopened timer expires (`TimeUp`), `Reveal Answer` flashes Team A's box red again. (b) In `BuzzerRun` with `autoRevealOnCorrect === false`, `handleCorrect()` leaves `status === QuizStatus.Buzzed` and `buzzedTeamId` populated without guarding `hasAdjudicatedSlideRef.current`, allowing double-clicks on `Correct` to award points twice. | Clear `lastWinningBoxIdRef.current = null` and `setIsLastSlideCorrectRef.current(null)` in `reopenInput()`; guard `if (hasAdjudicatedSlideRef.current) return;` in `handleCorrect`/`handleIncorrect` (and clear `buzzedTeamId` or disable adjudication buttons once adjudicated). |
| 6 | **minor** | `host-app/src-tauri/src/quiz_media/bundle.rs:439`, `host-app/src/lib/jsonValidators.ts:416`, `host-app/src/services/quizBundle.ts:196` | `extract_qhquiz_archive` only rewrites `"media/<file_name>"` strings present in the archive, and `validateQuizManifest` calls `validateQuizProgram` where `isSafeQuizMediaUrl` accepts any `qhmedia://localhost/<anyProgramId>/<asset>.<ext>` URL. A crafted `.qhquiz` manifest referencing another local program's `qhmedia://` URL passes import validation instead of being scoped strictly to the extracted archive. | In `extract_qhquiz_archive` (or `quizBundle.ts` post-validation), reject or strip any `Local` asset whose URL does not match `qhmedia://localhost/<new_program_id>/...` after archive extraction. |
| 7 | **minor** | `host-app/src/components/QuizManager/useQuizManagerState.ts:70-77,207-217` | Clicking **Restore Demo Quizzes** (`handleResetDemos`) updates `programs` in `useQuizPrograms`, but `useQuizManagerState`'s hydration `useEffect` only tracks `[isOpen, activeProgramId, ...]`. If a built-in demo is currently selected in the modal, `draftProgram` keeps showing stale pre-reset slides until reopened or switched. | Return the restored `QuizProgram[]` from `onResetDemos()` (or refresh `loadDraftFromProgram` for the active `id` inside `handleResetDemos`). |
| 8 | **minor** | `host-app/src/components/modes/quiz/{QuizTimerPanel,QuizAdjudicationPanel,QuizMediaBar}.tsx`, `host-app/src/components/QuizManager/quiz-program-manager-modal.tsx` | (a) `QuizTimerPanel` (9 props), `QuizAdjudicationPanel` (14 props), and `QuizProgramManagerModal` (11 props) exceed the `<= 8` props budget in `ui-component-gates.md` §B1. (b) `QuizMediaBar` does not reset `currentSec`/`durationSec` when `activeAsset?.id` or `resolvedSrc` changes and has no `onLoadedMetadata` seek/drift recovery if `el.currentTime` is set while `readyState === 0`. | Group timer/program callback props into typed `actions`/`timer` objects; reset `currentSec`/`durationSec` on `activeAsset?.id` change and apply `expectedSec` in `onLoadedMetadata` in both `QuizMediaBar` and `QuizMediaStage`. |
| 9 | **minor** | `host-app/src-tauri/src/quiz_media/mod.rs:338-339`, `host-app/src-tauri/src/quiz_media/protocol.rs:279-282`, `host-app/src/services/quizStorage.ts:163-164` | (a) Leftover scratch comment at `quiz_media/mod.rs:338-339`. (b) `protocol.rs:279-282` reads full files into `Vec<u8>` when no `Range` header is sent (bounded to 250 MiB; WebKit video/audio requests use `Range` and hit the 256 KiB `206` branch). (c) `quizStorage.ts:163-164` assigns `tx.oncomplete`/`tx.onerror` twice before overwriting them on lines 171-178. | Remove the scratch comment in `mod.rs:338-339` and the redundant handler lines in `quizStorage.ts:163-164`; note `protocol.rs` full-read behavior for un-ranged requests as an architectural constraint of `UriSchemeResponder`. |
| 10 | **minor** | `docs/en/features/31-mode-quiz.md`, `docs/en/features/README.md:39` | `docs/en/features/README.md` still lists Mode 11 as `Planned` and cites `src-tauri/src/quiz_media.rs` instead of `src-tauri/src/quiz_media/`, and `31-mode-quiz.md` still needs the 5 spec refinements from Design Plan §5.2 plus `docs/ru/` translation. *(Expected in Phase 5 Close.)* | Update `docs/en/features/31-mode-quiz.md`, `docs/en/features/README.md`, and `docs/en/{02,03,05}_*.md` in Phase 5 Close, then run `spec-writer` Mode 2 for `docs/ru/` parity. |

---

## Doc / DoD Checklist

1. **Doc & Protocol Conformance**
   - [x] Zero firmware changes; `quizHardwareSync.ts` uses existing Receiver Hub v2 ASCII commands (`CONFIG_BOX`, `CONFIG_ALL`, `SET_COLOR`, `HIGHLIGHT_WINNER`, `LOCK_ALL`, `RESTORE_STANDBY` + `reapplyStandbyColors()`).
   - [x] Rust `QuizMediaFileMeta` / `QuizImportedBundle` (`#[serde(rename_all = "camelCase")]`) match `services/quizMedia.ts` & `services/quizBundle.ts`.
   - [x] Swift `@_cdecl` symbols (`set_ios_quiz_media_root`, `ios_present_quiz_bundle_share`, `ios_present_quiz_bundle_picker`) match Rust `#[cfg(target_os = "ios")]` `extern "C"` signatures in `quiz_media/{mod,bundle}.rs`.
   - [ ] Phase 5 Close docs pending (`docs/en/features/31-mode-quiz.md`, `docs/en/features/README.md`, `docs/ru/` translation).
2. **Layering & Modularity**
   - [x] Pure engine in `modes/quiz/engine.ts` (`303`L); headless hooks in `modes/quiz/*.ts` (`45`–`624`L); admin/presenter UI split in `components/modes/quiz/*.tsx` (`62`–`370`L) and `components/QuizManager/*.tsx` (`94`–`373`L); Rust split into `quiz_media/{mod,protocol,bundle}.rs` (`743`/`369`/`738`L).
   - [x] All files remain under the 800-line hard ceiling (`G1_file_size = 0`).
   - [ ] `QuizTimerPanel`, `QuizAdjudicationPanel`, and `QuizProgramManagerModal` exceed the UI Gate B1 `<= 8` props budget (Finding #8).
3. **Type Safety & Localization**
   - [x] All new domain tokens (`OperatingMode.Quiz = 11`, `QuizInputMode`, `QuizSlideType`, `QuizStatus`, `QuizMediaKind`, `QuizMediaSource`, `QuizMediaTrack`, `StorageKey.Quiz*`) live in `host-app/src/types/enums.ts`.
   - [x] Strict 1:1 EN/RU parity in `host-app/src/i18n/{en,ru}/quiz.ts` (`191` lines each) and `modes.ts` (`useI18n.test.ts` passes); `G4=0`, `G5=0`, `G6=0`, `G7=0`, `G8=0`.
4. **Frontend & Game FSM Robustness**
   - [x] `MasterPause` freezes both `useQuizTimer` and `useQuizPlayback` and resumes cleanly when unpaused (`modes/quiz/index.ts:159-179`).
   - [x] `useLatest` refs are included in `useEffect`/`useCallback` dependency arrays (`GOT-022`; zero `react-hooks/exhaustive-deps` warnings in Quiz files).
   - [x] `ProjectorView.tsx:43` and `RoundControlCenter.tsx:40` exempt `OperatingMode.Quiz` from 0-box empty states.
   - [ ] `QuizMediaPicker` stale state across slide switches (Finding #2), `useQuizHardwareBridge` unmount race (Finding #3), and `reopenInput`/`handleCorrect` edge cases (Finding #5).
5. **Rust & iOS Native Safety**
   - [x] All 10 `quiz_media` commands and `qhmedia` protocol are registered in both `#[cfg(target_os = "ios")]` and `#[cfg(not(target_os = "ios"))]` builders in `host-app/src-tauri/src/lib.rs`.
   - [x] `ExternalDisplayManager+WebViewBridge.swift:70-72` configures `allowsInlineMediaPlayback = true`, `mediaTypesRequiringUserActionForPlayback = []`, and `QuizMediaSchemeHandler.shared` for `qhmedia`.
   - [x] `QuizMediaSchemeHandler.swift` tracks cancelled `WKURLSchemeTask` instances via `QuizMediaTaskState` and streams `256 KiB` chunks on a dedicated `DispatchQueue`; `QuizBundlePicker.swift` anchors `UIActivityViewController` popover and uses `UIDocumentPickerViewController(..., asCopy: true)`.
   - [x] `project.yml` uses `Sources` directory auto-discovery and `project.pbxproj` includes both new Swift files.
   - [ ] `QuizMediaPicker` async IPC `await` blocks iPadOS `<Input type="file">` user-gesture activation (Finding #1).
6. **Firmware Safety & Power**
   - [x] N/A — zero firmware files touched; existing Receiver Hub v2 ASCII protocol reused verbatim.
7. **Security & Capabilities**
   - [x] `tauri.conf.json` CSP permits `qhmedia: http://qhmedia.localhost` in `img-src`/`media-src` only; `capabilities/default.json` unchanged (`projector` remains unprivileged).
   - [x] `bundle.rs` & `protocol.rs` reject zip-slip (`..`, `/`, `\`, drive prefixes, NUL, `%`), symlinks, non-allowlisted extensions, `> 10 MiB` manifests, `> 250 MiB` media, `> 1 GiB` archives, and `> 500` entries; `jsonValidators.ts` restricts external URLs strictly to `https://`.
   - [ ] Foreign `qhmedia://localhost/<otherProgramId>/...` URLs in imported `.qhquiz` manifests are not rejected (Finding #6).
8. **Performance & Sub-5ms Latency**
   - [x] `QuizSyncState` (`v: 2`) carries only active slide metadata and `qhmedia://` / `https:` URLs (zero base64 blobs); `QuizPlaybackSync` emits on transitions only (`1000 ms` drift check `> 0.35 s` in `QuizMediaStage`); `quizHardwareSync.ts` diffs per-box targets and cancels stale bursts via `syncEpoch`.
9. **UI Design Guidelines**
   - [x] Indigo accent across `ModeSelector.tsx`, `ModeHeader`, `ProjectorHeader`, `Stepper`, `Switch`, and Quiz panels; dual-theme tokens; `GOT-026`-compliant destructive buttons/badges; `Button` / `Select` / `Input` touch targets `min-h-11`.
10. **Memory Bank, Tech Debt & Testing**
    - [x] Unit/component tests added (`quizEngine.test.ts`, `quizValidators.test.ts`, `quizStorage.test.ts`, `quizComponents.test.tsx`, `modeConfig.test.ts`, `modeRegistry.test.ts`; 7 Rust unit tests in `quiz_media/{protocol,bundle}.rs`).
    - [ ] `host-app/e2e/quiz-mode.spec.ts` missing (Finding #4).

---

## Verification Run

| Command | Scope | Result |
| :--- | :--- | :--- |
| `cd host-app && npm run build` | `tsc` (`noUncheckedIndexedAccess`) + Vite production bundle | **PASS** (`2202` modules, separate `admin-controls` & `presenter-view` chunks) |
| `cd host-app && npm test` | Vitest + RTL (`jsdom`) | **PASS** (`27` test files / `173` tests passed, `0` failed) |
| `cd host-app && npm run lint` | ESLint (`react-hooks`, `jsx-a11y`, `no-restricted-*`) | **PASS** (`0` errors, `123` warnings; zero hook/a11y/UI-barrel warnings in Quiz source files) |
| `cd host-app/src-tauri && cargo check --offline` | macOS Rust crate | **PASS** (`0` errors) |
| `cd host-app/src-tauri && cargo clippy --all-targets --offline -- -D warnings` | All Rust targets with warnings denied | **PASS** (`0` warnings) |
| `cd host-app/src-tauri && cargo test --offline` | Rust unit tests (`quiz_media::{protocol,bundle}::tests`) | **PASS** (`7` passed, `0` failed) |
| `cd host-app/src-tauri && cargo check --offline --target aarch64-apple-ios` | iOS Rust FFI & `#[cfg(target_os = "ios")]` compilation | **PASS** (`0` errors) |
| `./scripts/check-ui-gates.sh` | All 12 UI ratchet gates (`G1`–`G12`) | **PASS** (`UI gates passed.`, zero baseline increases: `G1=0`, `G2=0`, `G3=27`, `G4=0`, `G5=0`, `G6=0`, `G7=0`, `G8=0`, `G9=0`, `G10=0`, `G11=2`, `G12=5`) |
| `./scripts/check-memory-bank.sh` | Markdown link integrity & relative-path policy | **PASS** (`1292` refs checked, `0` missing, `0` absolute-path violations) |

*(Note: Xcode Swift compilation via `xcodebuild`, physical iPad AirPlay/HDMI external-display verification, and live Playwright `npm run test:e2e` were not executed in this review session.)*

---

## Architectural Notes & Suggested Tech-Debt Entries

- **TD candidate:** `QuizMediaBar` metadata-ready seek & `1000 ms` drift guard — `host-app/src/components/modes/quiz/QuizMediaBar.tsx` — if operator preview opens or switches tracks while paused (`readyState === 0`), seeking before `loadedmetadata` may be ignored without an `onLoadedMetadata` sync hook — add `onLoadedMetadata` position sync and reset `currentSec`/`durationSec` on asset change.
- **TD candidate:** Un-ranged `qhmedia://` full-buffer response in Rust — `host-app/src-tauri/src/quiz_media/protocol.rs:279-282` — `Tauri`'s `UriSchemeResponder` requires `Response<Vec<u8>>`, so requests omitting a `Range` header buffer up to `MAX_MEDIA_ENTRY_BYTES` (`250 MiB`); keep large media previewed via `<video>`/`<audio>` (which send `Range` `206`) or chunked streaming if Tauri exposes a streaming responder in a future version.
- **TD candidate:** Props-budget consolidation on Quiz panels — `host-app/src/components/modes/quiz/Quiz{TimerPanel,AdjudicationPanel}.tsx`, `host-app/src/components/QuizManager/quiz-program-manager-modal.tsx` — consolidate callbacks into grouped props objects to meet the `<= 8` props target in `ui-component-gates.md` §B1.

---

## Memory Notes

- New/changed terms: `QuizSyncState` (`v: 2`, includes `soloScores: Record<string, number>` alongside `podiumEntries`), `QuizSoloPlayer`, `QuizHardwareSyncController` (`createQuizHardwareSync`), `useQuizRoundActions`, `useQuizHardwareBridge`, `useQuizSoloPlayers`, `useResolvedQuizMedia` — Mode 11 implementation symbols (`host-app/src/modes/types.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src/modes/quiz/*.ts`).
- Decisions: Implementation confirms Draft `ADR-024` (`qhmedia://localhost/` dual Rust + Swift `QuizMediaSchemeHandler`, streaming `zip` crate + Swift `QuizBundlePicker`, `1 MiB` raw binary chunked uploads, `fflate` browser fallback) and Draft `ADR-025` (`GameSessionContext.quizInputMode` + optional 3rd parameter on `getAssignmentMode` / `getButtonDisplayLabel`, with `useStageTurnRecorder` explicitly skipping `OperatingMode.Quiz`). *(Record formally upon Phase 5 Close after Major findings are resolved.)*
- Gotchas:
  - In iPadOS `WKWebView`, awaiting Tauri IPC (`invoke("pick_and_import_quiz_media")`) before calling `inputRef.current?.click()` drops transient user-gesture activation; `isIos` callers must open `<Input type="file">` synchronously inside the click handler (tracked in Review Finding #1).
  - Unmounting a mode hook must not fire an unawaited `RESTORE_STANDBY` + `reapplyStandbyColors()` concurrently with `useModeSwitch.ts`, which asynchronously applies `DedicatedPerTeam` LED colors after `setMode(newMode)` (tracked in Review Finding #3).
- Code map changes: *(defer full curation until Major findings #1–#4 and Phase 5 Close docs land; new directories created under `host-app/src-tauri/src/quiz_media/`, `host-app/src/modes/quiz/`, `host-app/src/components/modes/quiz/`, `host-app/src/components/QuizManager/`, `host-app/src/services/quiz{Storage,Media,Bundle}.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src/i18n/{en,ru}/quiz.ts`, `host-app/src/components/ui/primitives/textarea.tsx`, `host-app/src-tauri/gen/apple/Sources/quest-hub/Quiz{MediaSchemeHandler,BundlePicker}.swift`)*.
- Stale memory: `docs/memory-bank/features/07-projector-display.md` still notes `capabilities/default.json` scopes permissions to `"windows": ["main"]`, whereas current `host-app/src-tauri/capabilities/default.json:5` lists `"windows": ["main", "projector"]`.


---

## Re-review (2026-11-28)

### Verdict: APPROVE WITH COMMENTS

All **4 Major** findings (#1–#4) and **5 code Minor** findings (#5–#9) from the initial audit are verified fixed in code, and the newly added user-directed enhancements (`RichTextEditor` + `FormattedText` allowlist sanitization, `QuizScoringMode.SharedScore`, `autoOpenInput`, `OptionalTimerCard` `<Stepper>`, `SlideListPanel` previews, and `QuizPresenterView` slide-count simplification) integrate cleanly without regressions.

### Finding Resolution Audit

| Initial # | Status | Verified Implementation Evidence |
| :--- | :--- | :--- |
| **#1 (Major)** | **Resolved** | `host-app/src/components/QuizManager/QuizMediaPicker.tsx:48,96-102` reads `usePlatform()` (`{ isIos, isTauri }`) and invokes `fileInputRef.current?.click()` synchronously when `!isTauri || isIos`, calling `runNativePick()` strictly on desktop (`isTauri && !isIos`). |
| **#2 (Major)** | **Resolved** | `host-app/src/components/QuizManager/SlideEditorForm.tsx:63,87,190` and `OptionBuilder.tsx:113` key `QuizMediaPicker` by slide/track/option identity, and `QuizMediaPicker.tsx:56-58` syncs `selectedKind` via `useEffect` on `[asset?.id, asset?.url, asset?.kind, defaultKind]` (manual HTTPS input was removed in favor of local upload / native picker). |
| **#3 (Major)** | **Resolved** | `host-app/src/modes/quiz/useQuizHardwareBridge.ts:41-46` removed `syncResetToStandby` from unmount cleanup and now calls only `controller.invalidateEpoch()`. |
| **#4 (Major)** | **Resolved** | Added `host-app/e2e/quiz-mode.spec.ts` (`328`L) covering 0-box rendering, demo seeding, `InfoSlide`, `BuzzerRun` lockout/reopen, `Choice` single/multi-select/`allowSingleCorrectWin`/`hideOptionsUntilInputOpen`, `TimeUp` + `+5s` Reopen, `MasterPause`, `ProjectLeaderboard`, `Final Podium`, and `.qhquiz` browser round-trip. *(Caller reported `28/28` Playwright E2E pass against `:1420`; E2E not re-run inside sandbox.)* |
| **#5 (Minor)** | **Resolved** | `host-app/src/modes/quiz/useQuizRoundActions.ts:234-240,457-505` resets `hasAdjudicatedSlideRef`, `lastWinningBoxIdRef`, and `isLastSlideCorrect` in `reopenInput()`, guards `hasAdjudicatedSlideRef.current` in `handleCorrect`/`handleIncorrect`, clears `buzzedTeamId` when `autoRevealOnCorrect === false`, and disables `Correct`/`Incorrect` in `QuizAdjudicationPanel.tsx:166,177` via `isSlideAdjudicated`. *(Tiny nit: `QuizAdjudicationPanel.tsx:188` can also check `&& !isSlideAdjudicated` to hide the `Reopen Input` prompt after `Correct` when `autoRevealOnCorrect === false`.)* |
| **#6 (Minor)** | **Resolved** | `host-app/src-tauri/src/quiz_media/bundle.rs:472` enforces `validate_manifest_qhmedia_refs(&manifest, &new_program_id)?` (covered by new Rust unit test `extract_rejects_foreign_qhmedia_references`), and `host-app/src/services/quizBundle.ts:230-255` applies `stripForeignLocalMedia(..., targetProgramId)`. |
| **#7 (Minor)** | **Resolved** | `host-app/src/components/QuizManager/useQuizManagerState.ts:214-223` awaits `onResetDemos()` returning the restored `QuizProgram[]` and refreshes `loadDraftFromProgram(refreshed)`. |
| **#8 (Minor)** | **Resolved** | Props consolidated (`QuizTimerPanel`: `2` props, `QuizAdjudicationPanel`: `2` props, `QuizProgramManagerModal`: `5` props); `QuizMediaBar.tsx:73-112` resets `currentSec`/`durationSec` on asset change and both `QuizMediaBar` & `QuizMediaStage.tsx:37-111` sync `expectedSec` in `onLoadedMetadata` (`readyState >= 1`). |
| **#9 (Minor)** | **Resolved** | Removed leftover scratch comment from `host-app/src-tauri/src/quiz_media/mod.rs` and duplicate `tx.oncomplete`/`tx.onerror` assignments from `host-app/src/services/quizStorage.ts:168-176`. |
| **#10 (Minor)** | **Open (Phase 5 Close)** | `docs/en/features/31-mode-quiz.md`, `docs/en/features/README.md`, and `docs/ru/` translation pass remain scheduled for Phase 5 Close (`spec-writer` + `memory-bank-curator`). |

### Additional Notes on New Additions
- **Rich Text (`host-app/src/lib/richText.tsx` `248`L, `host-app/src/components/ui/composite/rich-text-editor.tsx` `170`L):** `sanitizeRichText` strips unsafe subtrees (`SCRIPT`, `STYLE`, `NOSCRIPT`, `TEMPLATE`, `SVG`, `IFRAME`, `OBJECT`) and attributes, `FormattedText` renders native React elements with zero `dangerouslySetInnerHTML`, and `jsonValidators.ts:502,546,633` sanitizes imported rich text fields. *(Minor iPad HIG nit: `RichTextEditor` toolbar buttons at `rich-text-editor.tsx:133,138` use `size="xs"` / `min-h-9 min-w-9` (`36px`) rather than `min-h-11` (`44pt`).)*
- **Shared Score & Auto Open (`useQuizScoring.ts` `53`L, `OptionalTimerCard.tsx` `77`L):** `QuizScoringMode.SharedScore` cleanly maps `effectiveFormat` to `GameFormat.Solo` (`modes/quiz/index.ts:80-81`), suppresses `showLeaderboard`, and renders `quizFinalScoreTitle` on `QuizPresenterView`.

### Re-review Verification Run

| Command | Scope | Result |
| :--- | :--- | :--- |
| `cd host-app && npm run build` | `tsc` + Vite production bundle | **PASS** (`2205` modules, `0` errors) |
| `cd host-app && npm test` | Vitest + RTL (`jsdom`) | **PASS** (`27` test files / `179` tests passed, `0` failed) |
| `cd host-app && npm run lint` | ESLint (`react-hooks`, `jsx-a11y`, `no-restricted-*`) | **PASS** (`0` errors, `123` warnings; zero hook/a11y/UI-barrel warnings in Quiz source files) |
| `cd host-app/src-tauri && cargo check --offline` | macOS Rust crate | **PASS** (`0` errors) |
| `cd host-app/src-tauri && cargo clippy --all-targets --offline -- -D warnings` | All Rust targets with warnings denied | **PASS** (`0` warnings) |
| `cd host-app/src-tauri && cargo test --offline` | Rust unit tests (`quiz_media::{protocol,bundle}::tests`) | **PASS** (`8` passed, `0` failed) |
| `cd host-app/src-tauri && cargo check --offline --target aarch64-apple-ios` | iOS Rust FFI & `#[cfg(target_os = "ios")]` compilation | **PASS** (`0` errors) |
| `./scripts/check-ui-gates.sh` | All 12 UI ratchet gates (`G1`–`G12`) | **PASS** (`UI gates passed.`, zero baseline increases) |
| `./scripts/check-memory-bank.sh` | Markdown link integrity & relative-path policy | **PASS** (`1292` refs checked, `0` missing, `0` absolute-path violations) |

### Memory Notes (Re-review)
- New/changed terms: `QuizScoringMode` (`"teams"` | `"shared_score"`), `QUIZ_SHARED_SCORE_ID`, `useQuizScoring`, `RichTextEditor`, `FormattedText`, `sanitizeRichText`, `OptionalTimerCard` (`host-app/src/types/enums.ts`, `host-app/src/modes/quiz/useQuizScoring.ts`, `host-app/src/lib/richText.tsx`, `host-app/src/components/ui/composite/rich-text-editor.tsx`, `host-app/src/components/QuizManager/OptionalTimerCard.tsx`).
- Decisions: Re-review confirms `ADR-024`, `ADR-025`, and `RichTextEditor` zero-`dangerouslySetInnerHTML` allowlist pattern (`sanitizeRichText` + `FormattedText`) are ready for formal curation at Phase 5 Close.
- Gotchas:
  - In `QuizMediaPicker.tsx`, iOS `<Input type="file">` triggers must remain synchronous (`!isTauri || isIos`) so Tauri IPC `await` never drops iPadOS WebKit user-gesture activation.
  - `RichTextEditor` toolbar actions currently use `min-h-9 min-w-9` (`36px`); consider upgrading to `min-h-11 min-w-11` (`44pt`) during `ux-reviewer` iPad pass.
- Code map changes: *(defer full curation to Phase 5 Close alongside `31-mode-quiz.md` + `docs/ru/` translation; note additional files `host-app/src/lib/richText.tsx`, `host-app/src/components/ui/composite/rich-text-editor.tsx`, `host-app/src/modes/quiz/useQuizScoring.ts`, `host-app/src/components/QuizManager/OptionalTimerCard.tsx`, `host-app/e2e/quiz-mode.spec.ts`)*.
- Stale memory: Same `capabilities/default.json` note in `docs/memory-bank/features/07-projector-display.md` (`"windows": ["main", "projector"]`).
