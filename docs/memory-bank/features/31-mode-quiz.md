# Mode 11 — Quiz (`OperatingMode.Quiz = 11`) — Implementation Memory

**Docs:** [EN](../../en/features/31-mode-quiz.md) · [RU](../../ru/features/31-mode-quiz.md) ·
**Chapters:** [02 Gameplay Mechanics](../../en/02_gameplay_mechanics.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Configurable slide-deck trivia mode (`OperatingMode.Quiz = 11`, Indigo accent) supporting operator-authored `QuizProgram` decks (`QuizInfoSlide` + `QuizQuestionSlide`), two input formats (`BuzzerRun` verbal buzz-in and `Choice` 2–6 color-coded options), optional `pointsEnabled` (`Teams` leaderboard or `SharedScore` single-team) and `timerEnabled` toggles, rich-text formatting, `6` `QuizSlideLayout` templates, program/slide background images with readability scrim, local-only media (`Image`/`Audio`/`Video` via `QuizMediaSource.Local`), and portable `.qhquiz` ZIP bundle export/import. Reuses existing Receiver Hub v2 ASCII commands (`CONFIG_BOX`, `CONFIG_ALL`, `SET_COLOR`, `HIGHLIGHT_WINNER`, `LOCK_ALL`, `RESTORE_STANDBY`) with zero firmware modifications (`ADR-025`), and streams local media across desktop and dual-`WKWebView` iPadOS screens via `qhmedia://` (`ADR-024`).

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | Zero firmware changes; reuses Receiver Hub v2 ASCII protocol (`ADR-025`) |
| Native (Rust) | `host-app/src-tauri/Cargo.toml`, `host-app/src-tauri/tauri.conf.json`, `host-app/src-tauri/src/lib.rs`, `host-app/src-tauri/src/quiz_media/{mod,protocol,bundle,bundle_tests}.rs` | `zip = "2"`, `uuid` (`v4`); CSP `img-src`/`media-src` includes `qhmedia: http://qhmedia.localhost`; dual `ios`/`not(ios)` `qhmedia` protocol + 10 commands (`pick_and_import_quiz_media`, `begin/write/finish_quiz_media_upload`, `delete/prune_quiz_media`, `reconcile/duplicate_quiz_media_dir`, `export_quiz_bundle`, `import_quiz_bundle`); HTTP `206` Range streaming (`256 KiB` chunks); ZIP limits (`10 MiB` manifest, `250 MiB` entry, `1 GiB` total, `500` entries, foreign `qhmedia://` stripping) |
| Native (Swift/iOS) | `host-app/src-tauri/gen/apple/Sources/quest-hub/{QuizMediaSchemeHandler,QuizBundlePicker,ExternalDisplayManager+WebViewBridge}.swift`, `host-app/src-tauri/gen/apple/quest-hub.xcodeproj/project.pbxproj` | `QuizMediaSchemeHandler` (`WKURLSchemeHandler` serving `$APP_DATA/quiz-media` on external `WKWebView` with `206` Range + cancellation), `QuizBundlePresenter` (`ios_present_quiz_bundle_picker` `UIDocumentPickerViewController` `asCopy: true`, `ios_present_quiz_bundle_share` `UIActivityViewController` popover), `ExternalDisplayManager+WebViewBridge` (`allowsInlineMediaPlayback = true`, `mediaTypesRequiringUserActionForPlayback = []`, `qhmedia` handler) |
| Mode logic | `host-app/src/modes/quiz/{index,engine,defaults,types,useQuizPrograms,useQuizTimer,useQuizPlayback,useQuizScoring,useQuizHardwareBridge,useQuizRoundActions,useResolvedQuizMedia}.ts`, `host-app/src/modes/{config,registry,types}.ts` | `useQuizMode`, `buildDefaultQuizPrograms` (2 bilingual demos), `mapBoxesToOptions`, `buildOptionColors`, `evaluateChoiceSelection`, `computeQuizLeaderboard`, `getAssignmentMode` (Quiz overrides global `GameFormat`), `getButtonDisplayLabel`, `MODE_REGISTRY[OperatingMode.Quiz]` |
| Hooks / services / lib | `host-app/src/services/quiz{Storage,Media,Bundle}.ts`, `host-app/src/lib/{quizHardwareSync,jsonValidators,richText}.ts*`, `host-app/src/contexts/GameSessionContext.tsx`, `host-app/src/hooks/session/{useModeSwitch,useStageTurnRecorder}.ts` | `quest_hub_quiz_db` IndexedDB (`programs`, `meta`, `media_blobs`) + `fflate` browser `.qhquiz` fallback; `<= 1 MiB` chunked upload; `createQuizHardwareSync` (per-box diff + monotonic `syncEpoch`); `sanitizeRichText` / `FormattedText`; `quizInputMode` / `quizScoringMode` / `quizPointsEnabled` session bridge |
| Components | `host-app/src/components/modes/quiz/{admin-controls,presenter-view,QuizStagePanel,QuizTimerPanel,QuizMediaBar,QuizAdjudicationPanel,QuizMediaStage,QuizOptionGrid,QuizLeaderboardOverlay,QuizPodiumView}.tsx`, `host-app/src/components/QuizManager/{quiz-program-manager-modal,useQuizManagerState,ProgramSettingsForm,SlideListPanel,SlideEditorForm,SlideLayoutPicker,SlidePreviewStage,QuizMediaPicker,OptionBuilder,OptionalTimerCard}.tsx`, `host-app/src/components/{DeviceGrid,DeviceCard,ProjectorView,ModeSelector,RoundControlCenter}.tsx` | Fullscreen `ModalShell size="fullscreen" tone="indigo"`, 3-pane `xl+` editor + `ResizeObserver`-scaled `1280×960` `SlidePreviewStage`, `< xl` `Edit \| In-Game Preview` toggle, `RichTextEditor`, `BuzzerRun` `setupGuard`, `Choice + Teams` `TeamTurnBanner` (`hideAutoAdvance`, `hideLeaderboardButton`), `ProjectorView` 0-box exemption + background scrim, `QuizPodiumView` index-ordered columns |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.Quiz = 11`, `QuizInputMode`, `QuizScoringMode`, `QuizSlideType`, `QuizStatus`, `QuizMediaKind`, `QuizMediaSource.Local`, `QuizMediaTrack`, `QuizSlideLayout`, `StorageKey.Quiz*`, `QuizSyncState` (`GameStateSync` `v: 2`) |
| i18n | `host-app/src/i18n/{en,ru}/quiz.ts`, `host-app/src/i18n/{en,ru}/modes.ts` | `quiz*` keys (`232` lines each), `modeQuiz` (`Quiz` / `Квиз`), `modeQuizDesc` |
| Persistence | IndexedDB `quest_hub_quiz_db`, `localStorage` (`StorageKey.Quiz*`), `$APP_DATA/quiz-media/<programId>/` | `QuizProgramsFallback`, `QuizActiveProgramId`, `QuizActiveInputMode`, `QuizOperatorPreviewMuted` |
| Tests | `host-app/src/test/{quizEngine,quizValidators,quizStorage}.test.ts`, `host-app/src/test/quizComponents.test.tsx`, `host-app/src-tauri/src/quiz_media/{bundle_tests,protocol}.rs`, `host-app/e2e/quiz-mode.spec.ts` | Vitest (`27` files / `195` tests across suite), Cargo (`8/8` `quiz_media` tests), Playwright (`32/32` cases across `5` specs) |

## 3. Key Flows

### 3.1. Slide & Round Lifecycle (`useQuizMode` + `useQuizRoundActions`)
1. `QuizAdminControls` mounts `useQuizMode`, syncing `isRoundActive` and slim `QuizSyncState` (`v: 2`) via `useModeBridge` (`RoundControlCenter` / `ProjectorView` both exempt `OperatingMode.Quiz` from 0-box empty states).
2. `startQuiz()` advances from `QuizStatus.Idle` to `InfoSlide` (on info slides) or `ShowQuestion` / `InputOpen` (when `autoOpenInput` is true).
3. In `BuzzerRun`, first `BoxEventStatus.Pressed` (or host fallback click) pauses `useQuizTimer` + `useQuizPlayback`, plays `SoundEffectType.Buzzer`, calls `HIGHLIGHT_WINNER`, and enters `Buzzed`; host adjudicates `Correct` (`hasAdjudicatedSlideRef` prevents double-scoring) or `Incorrect` (`lockedOutIds` + `reopenInput()` when unlocked responders remain, else `RevealAnswer`).
4. In `Choice`, active online boxes map in ascending `box.id` order to `options[0..N-1]`. Single-answer or `allowSingleCorrectWin` transitions directly to `LockedIn` (`HIGHLIGHT_WINNER`) until `RevealAnswer`; multi-select (`correctCount >= 2 && !allowSingleCorrectWin`) toggles `selectedOptionIds` and updates box LEDs via `SET_COLOR` (`STILL` vs `BREATHING`) until host `lockAndReveal()` or `TimeUp` (`LOCK_ALL`).
5. `MasterPause` freezes both `useQuizTimer` (remembering active running state) and `useQuizPlayback` (`freezeForMasterPause`) without losing playback position.

### 3.2. Local Media & `.qhquiz` Bundle Pipeline
1. **Attach (`QuizMediaPicker`):** Desktop Tauri calls `pick_and_import_quiz_media` (`rfd`); iPadOS/Web calls `fileInputRef.current?.click()` **synchronously** (`GOT-029`) and streams `<= 1 MiB` raw IPC slices (`begin_quiz_media_upload` / `write_quiz_media_chunk` / `finish_quiz_media_upload`) into `$APP_DATA/quiz-media/<programId>/<assetId>.<ext>`, or falls back to IndexedDB `media_blobs` in plain browsers.
2. **Play (`useResolvedQuizMedia`):** Returns `qhmedia://localhost/<programId>/<assetId>.<ext>` directly in Tauri (served with HTTP `206` Range by Rust `protocol.rs` on main WebView and Swift `QuizMediaSchemeHandler` on external `WKWebView`), or creates a lifecycle-revoked `blob:` URL from IndexedDB on Web. `QuizMediaBar` defaults preview mute on (`StorageKey.QuizOperatorPreviewMuted`) so `QuizPresenterView` is the single audio output.
3. **Export / Import (`.qhquiz`):** `bundle.rs` (Tauri) or `fflate` (Web) packages `manifest.json` + `media/*`, enforces archive caps (`10 MiB` manifest, `250 MiB` entry, `1 GiB` total, `500` entries), validates paths against zip-slip/symlinks, rewrites `media/<file>` to fresh `programId` `qhmedia://` URLs, and strips any foreign `qhmedia://` references.

### 3.3. Hardware Mapping & Mode Switch Sync (`getAssignmentMode`)
1. `getAssignmentMode` (`host-app/src/modes/config.ts`) ignores global `GameFormat` for `OperatingMode.Quiz`:
   - `BuzzerRun` (`!(pointsEnabled && SharedScore)`): `DedicatedPerTeam` (`<QuickAssignmentToolbar />`, team `<Select>` on `DeviceCardHeader`, and `QuizStagePanel` `setupGuard` gating `Start Quiz` on `isBuzzerMappingIncomplete`).
   - `BuzzerRun` (`pointsEnabled && SharedScore`): `SoloIndividual`.
   - `Choice` (`pointsEnabled && Teams`): `SharedTeamRotation` (`<TeamTurnBanner hideAutoAdvance hideLeaderboardButton />`).
   - `Choice` (`!pointsEnabled || SharedScore`): `SoloIndividual`.
2. On mode exit, `useQuizHardwareBridge` only calls `controller.invalidateEpoch()` on unmount while `useModeSwitch` runs `restoreStandby()` + `reapplyStandbyColors()` (`GOT-031`).

## 4. Invariants & Business Rules
- **Local-only media:** `QuizMediaSource.Local` (`"local"`) is the only supported media source; HTTPS URL inputs are intentionally absent.
- **Toggling `pointsEnabled` / `timerEnabled` preserves stored defaults:** Disabled flags suppress scoring (`getSlidePoints`/`getSlidePenalty` → `0`), timers (`getSlideTimerMs` → `0`), and badges/inputs while keeping numeric defaults intact; `Finished` renders `"Quiz complete!"` (`!pointsEnabled`), `Final Score` (`SharedScore`), or index-ordered `QuizPodiumView` (`Teams`).
- **Spoiler-free projector:** `QuizPresenterView` displays `Slide N` (without `/ M`) and omits total slide counts from `Idle` and `InfoSlide`.
- **Single audio output:** Operator media preview starts muted (`QuizOperatorPreviewMuted`); `QuizMediaStage` syncs via anchor-based `QuizPlaybackSync` (`0.35 s` drift tolerance).

## 5. Decisions
- [`ADR-024`](../decisions.md#adr-024-dual-webview-qhmedia-custom-scheme-protocol--streaming-qhquiz-zip-bundles-local-only-media): Dual-WebView `qhmedia://` custom scheme protocol (`protocol.rs` + `QuizMediaSchemeHandler.swift`), streaming `.qhquiz` ZIP bundles, and local-only media policy.
- [`ADR-025`](../decisions.md#adr-025-mode-11-hardware-choreography-without-firmware-changes): Mode 11 hardware LED choreography over Receiver Hub v2 without firmware changes (`SET_COLOR` multi-select toggles, `useModeSwitch`-owned exit `RESTORE_STANDBY`).
- [`ADR-007`](../decisions.md#adr-007-four-model-button-assignment-architecture-mode_metadata_config), [`ADR-011`](../decisions.md#adr-011-mount-scoped-mode-plugin-hooks-roundcontrolcenter--gamestatesync), [`ADR-016`](../decisions.md#adr-016-versioned-per-mode-namespaced-gamestatesync-v-2-over-broadcastchannelwebkit-bridge): Assignment strategy, mount-scoped mode plugins, and `GameStateSync` `v: 2` (`quiz` slice).

## 6. Gotchas & Known Limitations
- [`GOT-029`](../gotchas.md): Synchronous `<input type="file">.click()` requirement inside user gestures on iPadOS (`QuizMediaPicker.tsx`).
- [`GOT-030`](../gotchas.md): Standalone `externalWebView` requires explicit `QuizMediaSchemeHandler` registration (`ExternalDisplayManager+WebViewBridge.swift`).
- [`GOT-031`](../gotchas.md): Mode unmount hooks must call `invalidateEpoch()` only, never async `restoreStandby()`.
- [`GOT-032`](../gotchas.md): `CONFIG_BOX` / `CONFIG_ALL` overwrite hub NVS `standby_*`; use `SET_COLOR` for transient highlights.
- [`GOT-033`](../gotchas.md): `Button variant="primary"` `dark:text-zinc-950` override (`dark:text-white` needed on `bg-indigo-600` / `bg-emerald-700` CTAs).
- [`GOT-034`](../gotchas.md): `< lg` split-view flex scroll collapse (`QuizProgramManagerModal`, `SlideListPanel`).
- [`GOT-035`](../gotchas.md): Playwright `.filter({ has })` locator scoping in `quiz-mode.spec.ts`.
- **Open debt & UX residuals:** `TD-021` (non-ranged `protocol.rs` full-file read), `TD-022` (`PressAll` E2E concurrency flake), `TD-023` (`UX-022`/`UX-026` minor authoring polish), `TD-024` (physical iPad AirPlay/HDMI & `.qhquiz` native picker hardware test), `TD-025` (physical ESP32 Hub + C3 LED bench test). See [docs/technical-debt.md](../../technical-debt.md) and [2026-11-28-quiz-mode-ux-audit.md](../../ux-reviews/2026-11-28-quiz-mode-ux-audit.md) (`APPROVED` 2026-11-29).

## 7. Extension Points
- **New `QuizSlideLayout` preset:** Add enum member to `QuizSlideLayout` in `host-app/src/types/enums.ts`, wireframe preview in `SlideLayoutPicker.tsx`, EN/RU `quizLayout*` keys in `i18n/{en,ru}/quiz.ts`, and layout branch in `presenter-view.tsx`.
- **Chunked non-ranged `qhmedia://` streaming (`TD-021`):** Replace `fs::read` on the non-ranged fallback in `host-app/src-tauri/src/quiz_media/protocol.rs` if memory spikes when serving large un-ranged files.

_Last curated: 2026-11-29 (Mode 11: Quiz release curation)_
