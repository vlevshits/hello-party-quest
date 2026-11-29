# Design Plan — Mode 11: Quiz (`OperatingMode.Quiz = 11`)

**Date:** 2026-11-28 · **Author:** architect-reviewer (Mode 1 — Architecture / Design Plan) · **Target Version:** `0.1.12+`
**Primary Input:** [`31-mode-quiz.md`](../en/features/31-mode-quiz.md)
**Memory Bank & Rules Consulted:** [`active-context.md`](../memory-bank/active-context.md), [`architecture.md`](../memory-bank/architecture.md), [`codebase-map.md`](../memory-bank/codebase-map.md), [`conventions-and-patterns.md`](../memory-bank/conventions-and-patterns.md), [`decisions.md`](../memory-bank/decisions.md), [`gotchas.md`](../memory-bank/gotchas.md), [`glossary.md`](../memory-bank/glossary.md), [`06-game-mode-framework.md`](../memory-bank/features/06-game-mode-framework.md), [`07-projector-display.md`](../memory-bank/features/07-projector-display.md), [`05-team-management.md`](../memory-bank/features/05-team-management.md), [`30-mode-guess-the-picture.md`](../memory-bank/features/30-mode-guess-the-picture.md), [`code-standards.md`](../../.agents/rules/code-standards.md), [`modular-architecture-and-file-size.md`](../../.agents/rules/modular-architecture-and-file-size.md), [`ui-component-gates.md`](../../.agents/rules/ui-component-gates.md), [`ios-deployment.md`](../../.agents/rules/ios-deployment.md).

> **Scope note:** Pre-implementation cross-tier design plan verified against the working tree on 2026-11-28. No source code, firmware, docs, or memory bank files were modified.

---

## 1. Cross-Tier Impact

| Tier | Files to Touch / Create | Summary |
| :--- | :--- | :--- |
| **Firmware (`firmware-receiver/`, `firmware-button-box/`)** | **None (0 files)** | Mode 11 exclusively reuses existing Receiver Hub v2 ASCII commands (`CONFIG_BOX`, `CONFIG_ALL`, `SET_COLOR`, `HIGHLIGHT_WINNER`, `LOCK`, `LOCK_ALL`, `UNLOCK`, `RESTORE_STANDBY`, `PAUSE_ALL`, `RESUME_ALL`). |
| **Native Rust (`host-app/src-tauri/`)** | `Cargo.toml`, `tauri.conf.json`, `src/lib.rs`, **new** `src/quiz_media/{mod,protocol,bundle}.rs` | Add `zip` crate (`deflate`, no default features); expand CSP `img-src`/`media-src` for `qhmedia:`; register `qhmedia` asynchronous URI scheme protocol with HTTP `206` byte-range streaming; add `quiz_media` Tauri commands + desktop `rfd` / iOS Swift FFI bridges; register all commands in both `ios` and `not(ios)` `generate_handler![]` blocks. |
| **Native Swift / iOS (`host-app/src-tauri/gen/apple/`)** | `Sources/quest-hub/ExternalDisplayManager+WebViewBridge.swift`, **new** `Sources/quest-hub/QuizMediaSchemeHandler.swift`, **new** `Sources/quest-hub/QuizBundlePicker.swift`, `project.yml` (via `xcodegen generate` if needed) | Configure `allowsInlineMediaPlayback = true`, `mediaTypesRequiringUserActionForPlayback = []`, and `QuizMediaSchemeHandler` (`qhmedia`) on `externalWebView`; add `@_cdecl` FFI hooks for `set_ios_quiz_media_root`, `UIDocumentPickerViewController` (`.qhquiz` import), and `UIActivityViewController` (`.qhquiz` share sheet). |
| **Frontend Types, Contexts & Config (`host-app/src/`)** | `types/enums.ts`, `modes/types.ts`, `modes/config.ts`, `modes/registry.ts`, `modes/index.ts`, `contexts/GameSessionContext.tsx`, `hooks/session/useModeSwitch.ts` | Add `OperatingMode.Quiz = 11`, Quiz enums & `StorageKey` entries, `QuizSyncState` (`v: 2`), dynamic `quizInputMode` in `GameSessionContext`, `getAssignmentMode(mode, format, quizInputMode?)`, and lazy `MODE_REGISTRY[OperatingMode.Quiz]`. |
| **Frontend Services & Lib (`host-app/src/`)** | **new** `services/quizStorage.ts`, **new** `services/quizMedia.ts`, **new** `services/quizBundle.ts`, `lib/quizHardwareSync.ts`, `lib/jsonValidators.ts` | IndexedDB `quest_hub_quiz_db` (`programs`, `meta`, `media_blobs`), Tauri media/ZIP IPC wrappers + browser fallback (`fflate` dynamic import), `manifest.json` + `https:` URL validation, and diffed `quizHardwareSync` sequencing. |
| **Frontend Mode Logic (`host-app/src/modes/quiz/`)** | **new** `{types,engine,defaults,useQuizPrograms,useQuizTimer,useQuizPlayback,index}.ts` | Pure unit-testable FSM/scoring/option-mapping/leaderboard helpers, 2 seeded demos (`BuzzerRun` & `Choice`), anchor-based countdown, `QuizPlaybackSync`, `MasterPause` freeze, and headless `useQuizMode`. |
| **Frontend UI (`host-app/src/components/`)** | `ModeSelector.tsx`, `ProjectorView.tsx`, `ProjectorView/projector-header.tsx`, `modes/shared/mode-header.tsx`, **new** `modes/quiz/{admin-controls,QuizStagePanel,QuizMediaBar,QuizTimerPanel,QuizAdjudicationPanel,presenter-view,QuizMediaStage,QuizOptionGrid,QuizLeaderboardOverlay,QuizPodiumView}.tsx`, **new** `QuizManager/{quiz-program-manager-modal,ProgramSettingsForm,SlideListPanel,SlideEditorForm,OptionBuilder,QuizMediaPicker,useQuizManagerState}.tsx/.ts` | Indigo accent (`ModeHeader` `"indigo"` tone), `ProjectorView` 0-box exemption, modular operator/presenter subcomponents, and full program/slide/media/`.qhquiz` manager modal (`<= 800` lines per file, `@/components/ui` barrel only). |
| **Localization & Tests (`host-app/src/`)** | **new** `i18n/{en,ru}/quiz.ts`, `i18n/index.ts`, `i18n/{en,ru}/modes.ts`, `test/quiz*.test.{ts,tsx}`, `test/mode{Config,Registry}.test.ts`, `e2e/quiz-mode.spec.ts` | Complete EN/RU `quiz*` keys, Vitest pure-logic + component tests, and Playwright E2E spec with Test Mode mock boxes. |
| **Docs & Memory Bank (`docs/`)** | `docs/en/features/31-mode-quiz.md` (minor spec corrections at Close), `docs/en/{02,03,05}_*.md`, `docs/ru/` translation pass at Close, `docs/memory-bank/` via `memory-bank-curator` | Align spec corrections listed in §5, finalize bilingual docs at Close, and record `ADR-024`, `ADR-025`, and `features/31-mode-quiz.md`. |

---

## 2. Protocol, IPC & State Contracts

### 2.1. Hardware Protocol (Zero Firmware Changes)
Mode 11 uses existing Receiver Hub v2 ASCII commands wrapped in `host-app/src/services/serialReceiver.ts`:
- `CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]` (`serialReceiver.configBox`)
- `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]` (`serialReceiver.configAll`)
- `SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]` (`serialReceiver.setColor`)
- `HIGHLIGHT_WINNER:<box_id>:<r>,<g>,<b>` (`serialReceiver.highlightWinner`)
- `LOCK:<box_id>` / `LOCK_ALL` / `UNLOCK:<box_id>` (`lockBox` / `lockAll` / `unlockBox`)
- `RESTORE_STANDBY` (`restoreStandby`) + `reapplyStandbyColors()` on reset/exit
- `PAUSE_ALL` / `RESUME_ALL` (owned by `useMasterPause`)

### 2.2. Custom Media Scheme (`qhmedia://localhost/<programId>/<assetId>.<ext>`)
- **Authority:** Always `localhost` (`qhmedia://localhost/<programId>/<assetId>.<ext>`), keeping `<programId>` in the URL pathname so WebKit/Chromium URL parsers never lowercase case-sensitive IDs as hostnames.
- **Rust Handler (`host-app/src-tauri/src/quiz_media/protocol.rs`):** Registered via `tauri::Builder::register_asynchronous_uri_scheme_protocol("qhmedia", ...)` in both `ios` and `not(ios)` builders. Resolves `<programId>/<assetId>.<ext>` strictly inside `$APP_DATA/quiz-media/`, rejects `..` / non-canonical escapes, returns `Content-Type`, `Accept-Ranges: bytes`, and supports `Range: bytes=start-[end]` (`206 Partial Content` + `Content-Range`) streamed in `256 KiB` chunks.
- **Swift Handler (`QuizMediaSchemeHandler.swift`):** Registered on `externalWebView` in `ExternalDisplayManager+WebViewBridge.swift` (`config.setURLSchemeHandler(QuizMediaSchemeHandler.shared, forURLScheme: "qhmedia")`). Reads from the root path pushed by Rust at startup via `@_cdecl("set_ios_quiz_media_root")` on a dedicated background `DispatchQueue` (`256 KiB` `FileHandle` chunks), parses HTTP `Range`, and tracks stopped `WKURLSchemeTask` instances in `webView(_:stop:)` to prevent `NSInternalInconsistencyException`.
- **CSP (`host-app/src-tauri/tauri.conf.json`):**
  - `img-src`: `'self' data: blob: https: asset: http://asset.localhost qhmedia: http://qhmedia.localhost`
  - `media-src`: `'self' data: blob: https: asset: http://asset.localhost qhmedia: http://qhmedia.localhost`
- **Capabilities (`host-app/src-tauri/capabilities/default.json`):** Unchanged; `"projector"` never calls privileged Tauri commands.

### 2.3. Tauri IPC Commands (`host-app/src-tauri/src/quiz_media/`)
Registered in **both** `#[cfg(target_os = "ios")]` and `#[cfg(not(target_os = "ios"))]` `tauri::generate_handler![]` blocks in `host-app/src-tauri/src/lib.rs`:

| Command | Arguments (`snake_case`) | Return | Platform Notes |
| :--- | :--- | :--- | :--- |
| `pick_and_import_quiz_media` | `program_id: String, kind: String` | `Result<Option<QuizMediaFileMeta>, String>` | Desktop uses `rfd::AsyncFileDialog` and copies directly to `$APP_DATA/quiz-media/<program_id>/`; iOS returns `Err` / `None` (iOS uses `<Input type="file">` → chunked binary write or optional file picker). |
| `begin_quiz_media_upload` | `program_id: String, asset_id: String, ext: String, expected_bytes: u64` | `Result<String, String>` | Validates extension & `<= 250 MiB` cap; returns upload token. |
| `write_quiz_media_chunk` | Raw `tauri::ipc::Request` binary body + headers (`x-upload-token`, `x-chunk-offset`) | `Result<(), String>` | Appends `<= 1 MiB` binary slices without JSON/base64 bloat. |
| `finish_quiz_media_upload` | `upload_token: String` | `Result<QuizMediaFileMeta, String>` | Atomically renames `.part` → `<asset_id>.<ext>`, returns `qhmedia://localhost/...` URL. |
| `delete_quiz_media` | `program_id: String, asset_id: String` | `Result<(), String>` | Removes matching `<asset_id>.*` inside `<program_id>/`. |
| `prune_quiz_media` | `program_id: String, keep_asset_ids: Vec<String>` | `Result<u32, String>` | Deletes unreferenced files inside `<program_id>/`. |
| `reconcile_quiz_media_dirs` | `valid_program_ids: Vec<String>` | `Result<u32, String>` | Deletes orphaned `<program_id>/` directories at startup. |
| `duplicate_quiz_media_dir` | `src_program_id: String, dst_program_id: String` | `Result<(), String>` | Hard-copies all media files when duplicating a program. |
| `export_quiz_bundle` | `program_json: String, slug: String` | `Result<bool, String>` | Streams `manifest.json` (`Deflated`) + `media/*` (`Stored`) to `.qhquiz`. Desktop: `rfd` save dialog; iOS: temp `.qhquiz` → `UIActivityViewController` FFI share sheet. |
| `import_quiz_bundle` | *(none)* | `Result<Option<QuizImportedBundle>, String>` | Desktop: `rfd` open dialog; iOS: `UIDocumentPickerViewController` FFI (`asCopy: true`). Validates archive & extracts `media/*` to `$APP_DATA/quiz-media/<new_program_id>/`; returns parsed `manifest.json` + resolved `qhmedia://` URLs. |

### 2.4. TypeScript Enums, Sync State & Persistence Keys (`host-app/src/`)
- **`host-app/src/types/enums.ts`:**
  - `OperatingMode.Quiz = 11`
  - `QuizInputMode` (`BuzzerRun = "buzzer_run"`, `Choice = "choice"`)
  - `QuizSlideType` (`Info = "info"`, `Question = "question"`)
  - `QuizStatus` (`Idle = "IDLE"`, `InfoSlide = "INFO_SLIDE"`, `ShowQuestion = "SHOW_QUESTION"`, `InputOpen = "INPUT_OPEN"`, `Buzzed = "BUZZED"`, `LockedIn = "LOCKED_IN"`, `TimeUp = "TIME_UP"`, `RevealAnswer = "REVEAL_ANSWER"`, `Finished = "FINISHED"`)
  - `QuizMediaKind` (`Image = "image"`, `Audio = "audio"`, `Video = "video"`)
  - `QuizMediaSource` (`Local = "local"`, `Https = "https"`)
  - `QuizMediaTrack` (`Question = "question"`, `Reveal = "reveal"`)
  - `StorageKey`: `QuizDbName = "quest_hub_quiz_db"`, `QuizProgramsFallback = "quest_hub_quiz_programs_v1"`, `QuizActiveProgramId = "quest_hub_quiz_active_program_v1"`, `QuizActiveInputMode = "quest_hub_quiz_active_input_mode_v1"`, `QuizOperatorPreviewMuted = "quest_hub_quiz_operator_muted_v1"`.
- **`GameStateSync` (`v: 2`, `host-app/src/modes/types.ts`):** Add `quiz?: QuizSyncState` carrying **only** the active slide slim projection (`currentSlide`), `mappedOptionBoxes`, `optionColors`, `selectedOptionIds`, `buzzedTeamId`, `lockedOutIds`, `timerDurationMs`, `timerRemainingMs`, `timerAnchorAt`, `playback: QuizPlaybackSync | null`, `showLeaderboard`, `isLastSlideCorrect`, `podiumEntries`, and `soloScores` (never full deck or media bytes).
- **i18n (`host-app/src/i18n/{en,ru}/quiz.ts` + `modes.ts`):** Dedicated `quiz.ts` EN/RU modules merged into `host-app/src/i18n/index.ts`, maintaining strict 1:1 key parity.

---

## 3. Architectural Design Decisions (1–10)

### Decision 1: Dynamic Assignment Mode (`BuzzerRun` vs `Choice`)
- **Choice:** Store `quizInputMode: QuizInputMode` (persisted via `usePersistentState(StorageKey.QuizActiveInputMode, ...)` defaulting to `QuizInputMode.BuzzerRun`) in `GameSessionContext` (`GameSessionStateValue` + `setQuizInputMode` in `GameSessionActionsValue`). Extend `getAssignmentMode(mode: OperatingMode, format: GameFormat, quizInputMode: QuizInputMode = QuizInputMode.BuzzerRun)` and `ButtonDisplayLabelOptions` (`quizInputMode?: QuizInputMode`) in `host-app/src/modes/config.ts`:
  - `OperatingMode.Quiz` + `QuizInputMode.BuzzerRun`: `GameFormat.Team` → `DedicatedPerTeam`, `GameFormat.Solo` → `SoloIndividual`.
  - `OperatingMode.Quiz` + `QuizInputMode.Choice`: `GameFormat.Team` → `SharedTeamRotation`, `GameFormat.Solo` → `SoloIndividual`.
- **Consumers updated:** `OperatorApp.tsx` (`ProjectorSyncBridge`), `DeviceGrid.tsx`, `DeviceCard.tsx`, `useModeSwitch.ts`, and `useStageTurnRecorder.ts` pass `quizInputMode` from `useGameSessionState()` (while `useStageTurnRecorder` explicitly skips `OperatingMode.Quiz` because Quiz scores `sessionTeams` directly via `updateTeamScore`, preventing spurious arcade stage rankings while still allowing `StageLeaderboardModal` to display sorted `sessionTeams`).
- **Rationale:** `DeviceGrid`, `DeviceCard`, and `ProjectorSyncBridge` evaluate `getAssignmentMode` outside `QuizAdminControls` (including before lazy-mount or when switching the active program in `QuizProgramManagerModal`). Optional 3rd parameter keeps all existing Modes `0`–`10` and `modeConfig.test.ts` 100% backward compatible.
- **Rejected Alternatives:**
  1. *Storing `quizInputMode` in `TeamsContext`:* couples mode rules to roster state and complicates provider dependency order.
  2. *Overriding `assignmentMode` only inside `useQuizMode`'s `GameStateSync`:* leaves `DeviceGrid` (`TeamTurnBanner` vs `QuickAssignmentToolbar`), `DeviceCard`, and `useModeSwitch` reading stale static metadata.

### Decision 2: Local Media Storage & Serving (Desktop + iPadOS External `WKWebView` + Browser Fallback)
- **Choice:** Unified logical scheme `qhmedia://localhost/<programId>/<assetId>.<ext>` backed by:
  1. **Desktop & iPadOS `main` WebView:** Rust `register_asynchronous_uri_scheme_protocol("qhmedia", ...)` reading from `$APP_DATA/quiz-media/` with HTTP `206 Partial Content` `Range` streaming.
  2. **iPadOS `externalWebView` (`ExternalDisplayManager+WebViewBridge.swift`):** Native Swift `QuizMediaSchemeHandler` (`WKURLSchemeHandler`) registered directly on `makeConfiguredExternalWebView()` reading the exact `$APP_DATA/quiz-media/` root passed from Rust via `set_ios_quiz_media_root`, with `256 KiB` chunked `FileHandle` reads, `Range` `206` support, and `webView(_:stop:)` task-cancellation safety.
  3. **Browser-Only Dev / Playwright (`!isTauriRuntime()`):** Store binary `Blob`s in same-origin IndexedDB (`quest_hub_quiz_db` → `media_blobs`); `QuizMediaBar` and `QuizMediaStage` resolve `qhmedia://localhost/...` via `URL.createObjectURL(blob)` in each window and revoke object URLs on unmount/change.
- **Rationale:** Because `ExternalDisplayManager+WebViewBridge.swift` constructs `externalWebView` directly via `WKWebView(frame:configuration:)`, Tauri's protocol handlers and `assetProtocol` do **not** attach to it, and `blob:` URLs from `main` cannot cross iOS `file://` `WKWebView` origins. Using `qhmedia://localhost/...` makes `QuizMediaAsset.url` and `QuizSyncState` completely platform-agnostic, zero-base64, and identical across `file://` release bundles and `http://localhost:1420` dev servers, with zero new permissions in `capabilities/default.json`.
- **Rejected Alternatives:**
  1. *Tauri `assetProtocol` + `convertFileSrc`:* encodes OS-specific paths into metadata and does not work inside Swift's standalone `externalWebView`.
  2. *Local `127.0.0.1` HTTP server in Rust:* requires dynamic port coordination, App Transport Security / `http://127.0.0.1` CSP relaxation, and exposes media to other local processes on macOS/iPadOS.
  3. *Inline base64 Data URIs in `GameStateSync`:* violates `TD-005` (`GOT-014`) and risks WebKit `evaluateJavaScript` OOM crashes on audio/video.

### Decision 3: `.qhquiz` ZIP & iPadOS Picker
- **Choice:**
  - **ZIP engine:** Rust `zip` crate (`version = "2"`, `default-features = false`, `features = ["deflate"]`) streaming `manifest.json` (`Deflated`) and `media/*` (`Stored` — already compressed formats) directly to/from disk; browser-only fallback (`!isTauriRuntime()`) dynamically imports `fflate`.
  - **iPadOS `.qhquiz` import/export:** Swift `QuizBundlePicker.swift` exposing `@_cdecl` async bridges for `UIDocumentPickerViewController` (`asCopy: true` → local sandbox URL → Rust `import_quiz_bundle`) and `UIActivityViewController` (anchored to `main` `UIViewController` `popoverPresentationController` for iPad export/AirDrop/Files).
  - **In-app local media attachment:** Desktop uses `rfd::AsyncFileDialog` (direct Rust copy); iPadOS uses `<Input type="file">` (allowing both Photo Library and Files selection) piped via `1 MiB` raw binary `tauri::ipc::Request` chunks (`begin/write/finish_quiz_media_upload`), with browser IndexedDB fallback when `!isTauriRuntime()`.
  - **Security & Limits:** Enforce zip-slip rejection (reject `..`, leading `/`, `\`, symlinks, NUL bytes, non-`manifest.json` / non-`media/<id>.<ext>` paths, and verify `canonical_dest.starts_with(&media_dir)`), `MAX_MANIFEST_BYTES = 10 MiB`, `MAX_MEDIA_ENTRY_BYTES = 250 MiB`, `MAX_BUNDLE_UNCOMPRESSED_BYTES = 1 GiB`, `MAX_ARCHIVE_ENTRIES = 500`, and extension/scheme allowlists (`https:` only for remote URLs).
- **Rationale:** Zero large binary payloads pass through JS memory or JSON IPC during `.qhquiz` round-trips, eliminating iPadOS Jetsam crashes while preserving native Photo Library access for slide media.
- **Rejected Alternatives:**
  1. *JS `jszip` over Tauri IPC for all platforms:* forces full archive bytes into `WKWebView` JS heap and breaks on 200+ MB video decks.
  2. *`<input type="file">` for `.qhquiz` on iPad:* forces JS to stream the entire ZIP across IPC into Rust.

### Decision 4: Program Metadata Persistence & Media Lifecycle
- **Choice:**
  - **IndexedDB (`quest_hub_quiz_db`, v1):** Three object stores: `"programs"` (`keyPath: "id"`), `"meta"` (`seeded_v1`, `schema_version`), and `"media_blobs"` (`keyPath: "key"` = `"<programId>/<assetId>"`, index `by_program` — browser fallback only). `localStorage` (`StorageKey.QuizProgramsFallback`) stores metadata-only fallback JSON if IndexedDB fails, and `StorageKey.QuizActiveProgramId` / `StorageKey.QuizActiveInputMode` track active selection via `usePersistentState`.
  - **Demo seeding:** First launch (`!meta.seeded_v1`) seeds `2` offline-capable built-in programs (`builtin-quiz-buzzer-demo` and `builtin-quiz-choice-demo`) via `buildDefaultQuizPrograms(t)`.
  - **Duplication & Cleanup:** **Copy-on-duplicate** (`duplicate_quiz_media_dir` in Rust / blob copy in browser) so every program owns an isolated `<programId>/` asset folder. Deleting a program deletes its folder; saving a program runs `prune_quiz_media(programId, referencedAssetIds)`; cancelling a modal edit deletes only `pendingUploadedAssetIds` uploaded during that unconfirmed edit session; startup runs `reconcile_quiz_media_dirs(existingProgramIds)` to sweep crash leftovers.
- **Rationale:** Per-program IndexedDB records prevent full-catalog serialization on every edit, and copy-on-duplicate avoids cross-program refcounting corruption on partial deletes or `.qhquiz` exports.
- **Rejected Alternatives:**
  1. *Global content-addressed refcounted media pool:* complicates `.qhquiz` deletion/pruning and risks dangling references across IndexedDB vs filesystem boundaries.

### Decision 5: Media Playback Sync Protocol (`QuizPlaybackSync`)
- **Choice:**
  ```ts
  export interface QuizPlaybackSync {
    track: QuizMediaTrack; // "question" | "reveal"
    assetId: string | null;
    isPlaying: boolean;
    positionSec: number;
    anchorEpochMs: number;
    playbackRate: number;
    commandSeq: number;
  }
  ```
  - **Authoritative side:** Operator `useQuizMode` (`useQuizPlayback`) is authoritative and emits `QuizPlaybackSync` **only on transitions** (`Play`, `Pause`, `Seek`, `Replay`, `TrackSwitch`, buzz auto-pause, `MasterPause`) — never at 10 Hz during playback.
  - **Sync & Drift Threshold:** Both Operator preview and `QuizMediaStage` compute `expectedSec = isPlaying ? positionSec + ((Date.now() - anchorEpochMs) / 1000) * playbackRate : positionSec`. On `commandSeq` or `assetId` change, seek immediately and play/pause; while `isPlaying`, check drift every `1000 ms` and resync only when `Math.abs(el.currentTime - expectedSec) > 0.35` s (`350 ms`).
  - **Single-Output Audio Policy:** `QuizPresenterView` is the authoritative venue audio output (`muted={false}`). `QuizAdminControls` (`QuizMediaBar`) defaults `operatorPreviewMuted = true` (persisted in `StorageKey.QuizOperatorPreviewMuted` with an inline mute/unmute toggle) to prevent acoustic echo across macOS/iPad speakers and HDMI/AirPlay speakers.
  - **Autoplay Policies:** Swift sets `config.allowsInlineMediaPlayback = true` and `config.mediaTypesRequiringUserActionForPlayback = []` on `externalWebView`. `QuizMediaStage` catches `el.play()` `NotAllowedError` and gracefully falls back to muted playback + subtle projector audio badge if a browser/desktop preview blocks unmuted autoplay.
  - **`MasterPause` Integration:** `useQuizMode` watches `isMasterPaused` prop (`RoundControlCenter.tsx:75`) in an effect: entering `MasterPause` snapshots/freezes `timerRemainingMs` and pauses `playback` (remembering `wasPlayingBeforeMasterPauseRef`); clearing `MasterPause` resumes the timer (if `InputOpen`) and resumes playback (if previously playing).
- **Rationale:** Epoch-anchored transition events eliminate `BroadcastChannel` / `evaluateJavaScript` bridge chatter while keeping video/audio tight within `350 ms`.
- **Rejected Alternatives:**
  1. *Streaming `currentTime` at 10 Hz from Operator to Projector:* saturates iOS `evaluateJavaScript` base64 bridge and causes continuous video seek stutter.

### Decision 6: Timer & Hardware LED Sequencing (Verified Against Firmware)
- **Timer:** `useQuizTimer` anchors `timerAnchorAt = Date.now()` on `Open Input` and computes remaining time monotonically from `timerRemainingMs - (Date.now() - timerAnchorAt)` (rendering at `100 ms` UI interval without placing `remainingMs` in effect dependencies, resolving `GOT-017`-style thrashing). Freezes on `Buzzed`, `LockedIn`, and `MasterPause`; `Pause/Resume`, `Reset`, and `+5s` mutate `timerRemainingMs` cleanly; hitting `0` fires `serialReceiver.lockAll()`, plays `SoundEffectType.TimerTick`, and enters `QuizStatus.TimeUp` without auto-revealing.
- **Hardware LED Mapping Verification (Zero Firmware Changes):**
  Every state in `31-mode-quiz.md` was verified against `firmware-receiver/src/serial_protocol.cpp`, `firmware-receiver/src/device_registry.cpp`, and `firmware-button-box/src/{espnow_link,led_engine}.cpp`:

| Quiz Stage | `BuzzerRun` Command(s) | `Choice` Command(s) | Firmware Behavior Verified |
| :--- | :--- | :--- | :--- |
| **`InfoSlide`** | `CONFIG_ALL:30,41,82:BREATHING:1` (dim indigo ambient, locked) or `(0,0,0)` | `CONFIG_ALL:30,41,82:BREATHING:1` | `CONFIG_ALL` sets `locked=1, soft_locked=1` (`CMD_LOCK` custom RGB) in 1 command. **Note:** overwrites NVS `standby_*`. |
| **`ShowQuestion`** | Assigned: `CONFIG_BOX:<id>:<teamRgb>:STILL:1`; Unassigned: `CONFIG_BOX:<id>:0,0,0:STILL:1` | Mapped `0..N-1`: `CONFIG_BOX:<id>:<optRgb>:STILL:1`; Extra `>=N`: `CONFIG_BOX:<id>:0,0,0:STILL:1` | `led_engine.cpp:23` forces all 32 LEDs black `(0,0,0)` and suppresses offline cardinal pulse. |
| **`InputOpen`** | Eligible: `CONFIG_BOX:<id>:<teamRgb>:BREATHING:0`; Locked-out: `CONFIG_BOX:<id>:0,0,0:STILL:1` | Mapped: `CONFIG_BOX:<id>:<optRgb>:BREATHING:0`; Extra: `CONFIG_BOX:<id>:0,0,0:STILL:1` | `CONFIG_BOX` `:0` unlocks and updates color/anim in 1 packet (zero red flash). |
| **`Buzzed` / `LockedIn`** | `HIGHLIGHT_WINNER:<boxId>:<teamRgb>` (fallback `LOCK_ALL` if host-clicked with 0 bound boxes) | `HIGHLIGHT_WINNER:<chosenBoxId>:<optRgb>` | Winner pulses `ANIM_PULSE`; all others enter `soft_locked=1` dim red `(50,0,0)` `ANIM_STILL` in **1 command**. |
| **`Choice` Multi-Select Toggle** | — | Toggle ON: `SET_COLOR:<id>:<optRgb>:STILL`; Toggle OFF: `SET_COLOR:<id>:<optRgb>:BREATHING` | `SET_COLOR` keeps box unlocked (`dev.locked == false`), clears `STATE_SUCCEEDED` immediately to `STATE_IDLE`, and never writes NVS! |
| **`TimeUp`** | `LOCK_ALL` | `LOCK_ALL` | Hard red lock (`CMD_LOCK` `255,0,0`) across all active boxes; picks remain in React state for Reveal. |
| **`RevealAnswer`** | Correct: `CONFIG_BOX:<winId>:0,255,0:PULSE:1` + others `CONFIG_BOX:<id>:0,0,0:STILL:1`; Incorrect: `CONFIG_BOX:<winId>:255,0,0:STILL:1` + others `0,0,0` | Correct opt(s): `CONFIG_BOX:<id>:0,255,0:PULSE:1`; Wrong chosen opt(s): `CONFIG_BOX:<id>:255,0,0:STILL:1`; Other: `0,0,0:STILL:1` | `CMD_LOCK` + `ANIM_PULSE` / `ANIM_STILL` locks boxes while pulsing green or holding red (`led_engine.cpp:75-87`). |
| **Reset / Exit** | `RESTORE_STANDBY` + `reapplyStandbyColors()` | `RESTORE_STANDBY` + `reapplyStandbyColors()` | **Critical:** Because `CONFIG_BOX`/`CONFIG_ALL` overwrite hub NVS `standby_*`, `resetQuiz()` **must** call `reapplyStandbyColors()` (matching `useModeSwitch.ts:47`) so user palette standby lighting is restored. |

- **BLE Throughput & Latency Budget (10 Boxes):**
  - `ble.rs` chunks at `180` B (`WriteType::WithoutResponse`); each `CONFIG_BOX` line is `~33` B (1 GATT write).
  - `ble_nus.cpp` has `BLE_TX_QUEUE_DEPTH = 48` at `4 ms` pacing, and each `CONFIG_BOX` emits `3` TX telemetry lines (`30` lines max for `10` boxes `< 48` limit, draining in `~120 ms`).
  - `quizHardwareSync.ts` maintains a `lastSyncedMap: Map<number, BoxHardwareTarget>` per session and **diffs** so only boxes whose `(r, g, b, anim, locked)` changed are transmitted, plus a monotonic `syncEpochRef` to abort stale async bursts immediately when the operator advances states rapidly.

### Decision 7: Projector Leaderboard Overlay & Podium Data Source
- **Choice:** Unify `podiumEntries: QuizLeaderboardEntry[]` (`{ id, name, color, score, rank }`) via `computeQuizLeaderboard(gameFormat, sessionTeams, soloPlayers)`:
  - **`GameFormat.Team`:** Reads `sessionTeams` (updated live via `teamManager.updateTeamScore(teamId, delta)`). `StageLeaderboardModal` (`ModalId.Leaderboard`) works identically from `QuizAdminControls`'s quick button.
  - **`GameFormat.Solo`:** `useQuizMode` maintains session `soloPlayers: Record<string, QuizSoloPlayer>`:
    - In `BuzzerRun` + `Solo`: auto-seeds active non-excluded boxes (`id: "box-" + box.id`, `name: "${t('playerPrefix')} ${ordinal}"`, `color: box.color`).
    - In `Choice` + `Solo`: physical boxes represent options `A..F` rather than players, so `QuizAdjudicationPanel` provides a lightweight Solo Player selector / `+ Add Player` (or default `"Party"` / `"Player 1"` target) so Solo `Choice` scores still feed both **Project Leaderboard** overlay and **End-of-Quiz Podium**.
  - **Payload sizing:** `useQuizMode` publishes `podiumEntries` in `QuizSyncState` whenever `showLeaderboard === true` or `status === QuizStatus.Finished` (or compactly on score changes).

### Decision 8: Module Decomposition (`<= 800`-Line Ceiling & UI Gates)
All files target `100–350` lines (zero files `> 600` lines; hard ceiling `800`), import UI solely via `@/components/ui`, keep `@tauri-apps/api/*` strictly out of `components/**` (`G10`), use `<Input type="file">` (`G2`), `usePersistentState` (`G3`), `enums.ts` (`G4`), `useT()` (`G6–G8`), `clearTimeout` (`G11`), and stable entity IDs (`G12`):
- **Headless Hook & Pure Logic (`host-app/src/modes/quiz/`):** `types.ts`, `engine.ts`, `defaults.ts`, `useQuizPrograms.ts`, `useQuizTimer.ts`, `useQuizPlayback.ts`, `index.ts`.
- **Services & Lib:** `services/quizStorage.ts`, `services/quizMedia.ts`, `services/quizBundle.ts`, `lib/quizHardwareSync.ts`, `lib/jsonValidators.ts`.
- **Admin Subpanels (`host-app/src/components/modes/quiz/`):** `admin-controls.tsx`, `QuizStagePanel.tsx`, `QuizMediaBar.tsx`, `QuizTimerPanel.tsx`, `QuizAdjudicationPanel.tsx`.
- **Presenter Subcomponents (`host-app/src/components/modes/quiz/`):** `presenter-view.tsx`, `QuizMediaStage.tsx`, `QuizOptionGrid.tsx`, `QuizLeaderboardOverlay.tsx`, `QuizPodiumView.tsx`.
- **Manager Modal (`host-app/src/components/QuizManager/`):** `quiz-program-manager-modal.tsx`, `ProgramSettingsForm.tsx`, `SlideListPanel.tsx`, `SlideEditorForm.tsx`, `OptionBuilder.tsx`, `QuizMediaPicker.tsx`, `useQuizManagerState.ts`.
- **Registry, Enums, i18n:** `types/enums.ts`, `modes/types.ts`, `modes/config.ts`, `modes/registry.ts`, `i18n/{en,ru}/quiz.ts`, `i18n/index.ts`.

---

## 4. Sequencing (Implementation Phasing & Verification)

1. **Phase 1 — Native Media & `.qhquiz` Infrastructure (`native-developer`):**
   - Implement `host-app/src-tauri/src/quiz_media/{mod,protocol,bundle}.rs`, `Cargo.toml` (`zip`), `tauri.conf.json` CSP, `lib.rs` dual `ios`/`not(ios)` handlers + `qhmedia` protocol.
   - Implement Swift `QuizMediaSchemeHandler.swift`, `QuizBundlePicker.swift`, and `ExternalDisplayManager+WebViewBridge.swift` updates (`allowsInlineMediaPlayback`, `mediaTypesRequiringUserActionForPlayback`, `setURLSchemeHandler`), then run `xcodegen generate`.
   - *Verify:* `cd host-app/src-tauri && cargo check && cargo clippy --all-targets`; iOS Xcode build check.
2. **Phase 2 — Frontend Contracts, Storage, Pure Logic & Mode Hook (`frontend-developer`):**
   - Add enums/keys (`enums.ts`), `GameSessionContext` `quizInputMode`, `modes/{config,types}.ts`, `useModeSwitch.ts`, `i18n/{en,ru}/quiz.ts`, `services/quiz{Storage,Media,Bundle}.ts`, `lib/{quizHardwareSync,jsonValidators}.ts`, and `modes/quiz/*`.
   - *Verify:* `npm run build`; Vitest suite for `engine.ts`, `modeConfig.test.ts`, `useI18n.test.ts`, `quizStorage.ts`, and `jsonValidators.ts`.
3. **Phase 3 — Operator, Presenter & Manager UI (`frontend-developer`):**
   - Add `ModeHeader` `"indigo"` tone, `ProjectorHeader`, `ProjectorView` 0-box exemption, `ModeSelector`, `MODE_REGISTRY` entry, `components/modes/quiz/*`, and `components/QuizManager/*`.
   - *Verify:* `npm run build`, `npm run lint`, `./scripts/check-ui-gates.sh` (all 12 gates pass with zero baseline increases), and Vitest RTL tests.
4. **Phase 4 — E2E, Hardware/BLE & iPad External Display Verification (`qa-analyst`, `ux-reviewer`):**
   - Add `host-app/e2e/quiz-mode.spec.ts` covering `BuzzerRun`, `Choice` single/multi/`allowSingleCorrectWin`, `InfoSlide`, `MasterPause`, leaderboard/podium, `.qhquiz` round-trip, and `ProjectorApp` sync across `desktop` (`1280×800`) and `ipad` (`1024×768`).
   - Deploy to physical iPad Mini (`ios-deployment.md`) + AirPlay/HDMI external display to verify `qhmedia://` video/audio inline autoplay, `Range` seeking, no double-audio echo, and `.qhquiz` native share/pick sheets; run `ux-reviewer` audit.
5. **Phase 5 — Close, Documentation & Memory Bank (`spec-writer`, `memory-bank-curator`):**
   - Apply §5 spec refinements to `docs/en/features/31-mode-quiz.md` + `docs/en/{02,03,05}_*.md`, translate `docs/ru/` + `README.ru.md`, and run `memory-bank-curator` + `./scripts/check-memory-bank.sh`.

---

## 5. Risks, Mitigations & Recommended Spec Corrections

### 5.1. Key Risks & Mitigations
- **iOS `externalWebView` scheme isolation & `Range` streaming:** Solved via native `QuizMediaSchemeHandler.swift` + `206 Partial Content` + `webView(_:stop:)` cancellation tracking.
- **Video codec support in `WKWebView`:** `WebM` (VP8/VP9/AV1) fails or lacks hardware decode in macOS/iPadOS `WKWebView`. Recommend **MP4 (H.264 + AAC)** / **MOV** in `QuizMediaPicker`, detect `.webm` uploads to display a localized non-blocking codec warning, and validate playback capability.
- **iPadOS large-file OOM / Jetsam:** Mitigated by Rust streaming `zip`, Swift native `.qhquiz` file-URL picker/share, `1 MiB` raw binary chunked uploads, `256 KiB` scheme read chunks, and `250 MiB` / `1 GiB` hard caps.
- **BLE burst & NVS `standby_*` overwrite:** Mitigated by per-box state diffing in `quizHardwareSync.ts`, sequential async cancellation tokens, `<= 30` TX lines per worst-case 10-box transition (`< 48` `BLE_TX_QUEUE_DEPTH`), and `reapplyStandbyColors()` on `resetQuiz()`.
- **Double audio echo & desktop autoplay:** Mitigated by defaulting operator preview audio to muted (`StorageKey.QuizOperatorPreviewMuted`) and handling `NotAllowedError` gracefully in `QuizMediaStage`.
- **`GOT-022`, `GOT-025` & `ui-gates`:** Pass `useLatest` refs into dependency arrays (`GOT-022`), keep `QuizSyncState` out of `StorageEvent`-mirrored projector settings (`GOT-025`), and maintain `G1..G12` at or below baseline (`./scripts/check-ui-gates.sh`).

### 5.2. Recommended Spec Corrections for `docs/en/features/31-mode-quiz.md`
1. **§4.1 (line 163) `QuizMediaAsset.url`:** Change `qhmedia://<programId>/<assetId>.<ext>` to `qhmedia://localhost/<programId>/<assetId>.<ext>` so standard URL parsers do not lowercase `<programId>` as a host.
2. **§5 (line 200) CSP:** Update both `img-src` and `media-src` in `tauri.conf.json` to include `qhmedia: http://qhmedia.localhost`.
3. **§2 LED Table & §5 Hardware Sync:** Document that `CONFIG_BOX`/`CONFIG_ALL` overwrite receiver hub NVS `standby_*`, requiring `reapplyStandbyColors()` after `RESTORE_STANDBY` on `resetQuiz()`, and document `SET_COLOR:<id>:<rgb>:STILL|BREATHING` for unlocked `Choice` multi-select toggles.
4. **§3.1 / §4.1 `QuizPlaybackSync` & `QuizStatus`:** Add `assetId: string | null` to `QuizPlaybackSync`, show `LockedIn -> RevealAnswer` in the Mermaid FSM, and list `StorageKey.QuizActiveInputMode` / `StorageKey.QuizOperatorPreviewMuted`.
5. **§2 / §7 Audio Output & Codecs:** Document operator muted-by-default preview (preventing venue double-audio echo), Swift `UIDocumentPickerViewController` / `UIActivityViewController` FFI for `.qhquiz`, and MP4 (H.264/AAC) codec recommendation with `.webm` warning.

---

## Memory Notes
- New/changed terms: `QuizInputMode` (`buzzer_run` / `choice`), `QuizStatus` (`Idle`..`Finished`), `QuizPlaybackSync`, `QuizSyncState`, `qhmedia://localhost/<programId>/<assetId>.<ext>`, `.qhquiz` — Mode 11 Quiz domain contracts (`host-app/src/types/enums.ts`, `host-app/src/modes/quiz/types.ts`).
- Decisions (drafted for implementation Close, not yet shipped):
  - **Draft `ADR-024`: Dual-WebView `qhmedia://localhost/` Media Serving + Streaming `.qhquiz` ZIP Pipeline** — Use `qhmedia://localhost/<programId>/<assetId>.<ext>` served by Rust `register_asynchronous_uri_scheme_protocol` (desktop + main iOS) paired with Swift `QuizMediaSchemeHandler` (`WKURLSchemeHandler`) on `externalWebView` with HTTP `206` `Range` support, Rust streaming `zip` + Swift `UIDocumentPickerViewController`/`UIActivityViewController` FFI for `.qhquiz`, and copy-on-duplicate `$APP_DATA/quiz-media/<programId>/` isolation (browser fallback uses `quest_hub_quiz_db` `media_blobs` + dynamic `fflate`). *Rejected:* `assetProtocol` (fails on standalone Swift `externalWebView`), local HTTP server, JS `jszip` over IPC, base64 Data URIs.
  - **Draft `ADR-025`: Session-Level Dynamic `QuizInputMode` Resolution Extending `ADR-007`** — Store `quizInputMode` in `GameSessionContext` (backed by `StorageKey.QuizActiveInputMode`) and add an optional 3rd `quizInputMode` parameter to `getAssignmentMode` / `getButtonDisplayLabel` (`host-app/src/modes/config.ts`) so `DeviceGrid`, `DeviceCard`, `useModeSwitch`, and `ProjectorSyncBridge` switch cleanly between `DedicatedPerTeam`/`SoloIndividual` (`BuzzerRun`) and `SharedTeamRotation`/`SoloIndividual` (`Choice`) without breaking Modes `0`–`10` (`ADR-007`). *Rejected:* storing `quizInputMode` in `TeamsContext` or overriding `assignmentMode` only inside `GameStateSync`.
- Gotchas:
  - `CONFIG_BOX` and `CONFIG_ALL` (`firmware-receiver/src/serial_protocol.cpp:165-252`) overwrite persistent `dev.standby_r/g/b/anim` in hub NVS; Mode 11 `resetQuiz()` must follow `RESTORE_STANDBY` with `reapplyStandbyColors()`, whereas `SET_COLOR` (`:480-517`) updates transient RGB/anim without writing NVS.
  - Swift `ExternalDisplayManager+WebViewBridge.swift:66-99` constructs `externalWebView` directly outside Tauri, so Tauri's `register_asynchronous_uri_scheme_protocol` does not attach to the iPad external display without a matching Swift `WKURLSchemeHandler` + `mediaTypesRequiringUserActionForPlayback = []`.
- Code map changes: *(pending implementation — see §1 table)*.
- Stale memory: `docs/memory-bank/features/07-projector-display.md` notes `capabilities/default.json` scopes permissions to `"windows": ["main"]`, whereas current `host-app/src-tauri/capabilities/default.json:5` lists `"windows": ["main", "projector"]` (with only `core:default` and `opener:default`).
