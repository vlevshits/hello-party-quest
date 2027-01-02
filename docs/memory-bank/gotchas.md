# Gotchas, Pitfalls & Non-Obvious Invariants (`GOT-NNN`)

Verified against current source code with exact `file:line` citations and cross-linked to [docs/technical-debt.md](../technical-debt.md) (`TD-001`..`TD-025`) and reviews. Never renumber entries; strike resolved items (`~~GOT-00X~~ — fixed in <commit/scope>`).

---

### ~~GOT-001: `saveHotkey` Invokes `"set_hotkey"` Mismatch & Rust Fires Enigo Keystrokes in All 11 Modes~~ *([`TD-003`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/lib.rs`, `host-app/src/hooks/devices/useHotkeys.ts`, `host-app/src/hooks/session/useMacroGate.ts`
- **Resolution:** `serial.rs` exposes `set_hotkey`, `update_hotkey_map`, `get_hotkey_map`, and `set_macros_enabled` (registered on both iOS and desktop in `lib.rs`); `handle_serial_line` gates `macros::trigger_macro` behind `app_state.macros_enabled` driven by `useMacroGate` (`OperatingMode.Simple` only).

### ~~GOT-002: Locked Boxes Force Solid Red `(255,0,0)` on Hardware & `LOCK`/`UNLOCK`/`SET_ANIM` Overwrite NVS Standby Colors~~ *([`TD-001`](../technical-debt.md) Resolved)*
- **Where:** `firmware-receiver/src/device_registry.h`, `firmware-receiver/src/device_registry.cpp`, `firmware-button-box/src/main.cpp`
- **Resolution:** `RegisteredDevice` separates persistent `standby_r/g/b/anim` (written by `saveDevice()`) from transient `r/g/b/anim_mode`. `firmware-button-box` applies `(r, g, b, anim_mode)` across all opcodes `1..5` (including `CMD_LOCK = 2`) and gates the `500 ms` `STATE_LOCKED` red flash on `expectingResponse`, allowing `sendConfigToBox()` to emit `CMD_LOCK` directly for both Hard Red Lock `(255, 0, 0, ANIM_STILL)` and Custom-RGB Lock `(dev.r, dev.g, dev.b, dev.anim_mode)` without `processSoftLockTimers()`. *(Pending physical hardware flash smoke test.)*

### GOT-003: macOS `enigo` Crashes (`SIGTRAP` / `SIGABRT`) Without Raw Carbon Keycodes & `AXIsProcessTrusted()`
- **Where:** `host-app/src-tauri/src/macros.rs:75-92`, `host-app/src-tauri/src/serial.rs:304-319`, `host-app/src-tauri/src/serial.rs:345-353`
- **Pitfall:** Calling `enigo::Key::Layout(char)` from background threads (`serialport` reader thread or Tokio BLE task) invokes macOS `TISCopyCurrentKeyboardInputSource` off the main queue and crashes with `SIGTRAP`/`EXC_BREAKPOINT`. `char_to_key` maps ASCII `[a-z0-9]` and punctuation to raw Carbon keycodes via `macos_carbon_keycode` (`Key::Other(code)`), and `trigger_macro` must remain gated by `has_accessibility_permission()` (`AXIsProcessTrusted()`).

### ~~GOT-004: BLE & Serial Reconnect Races + `task_handle.abort()` Requirement~~ *([`TD-009`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src-tauri/src/ble.rs`, `host-app/src-tauri/src/serial.rs`
- **Resolution:** `ble.rs` awaits `subscribe()` before opening the notification stream, isolates reader tasks with a per-session `stop_flag`, awaits prior `p.disconnect()`, and aborts `s.task_handle.abort()` on disconnect; `serial.rs` likewise isolates reader threads via `stop_flag` with zero `.unwrap()` calls.

### GOT-005: iOS `ExternalDisplayManager` Main-Thread UIKit, iPadOS 27 `UISceneAccessory` / AirPlay Fallback & `WeakScriptMessageHandler` ([`TD-009`](../technical-debt.md) Resolved)
- **Where:** `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:40-80`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:146-173`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:370-454`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:509-540`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager+SceneAccessory.swift:5-123`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager+WebViewBridge.swift:4-41`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplaySceneDelegate.swift:4-8`, `host-app/src/hooks/projector/syncChannel.ts:48-67`, `host-app/src/hooks/projector/useProjectorReceiver.ts:78-84`
- **Pitfall:** `WKUserContentController` retains handlers and throws if `projectorSync`/`requestProjectorSync` are registered twice (`WeakScriptMessageHandler` + remove-before-add required), and iOS `file://` `WKWebView`s require the WebKit `postMessage` bridge alongside `BroadcastChannel`. Both `@_cdecl` FFI entry points (`open_ios_projector_view` / `is_external_screen_connected`) marshal UIKit calls onto `@MainActor` / `DispatchQueue.main` (`sync` for `is_external_screen_connected`, `async` for `open_ios_projector_view`). On iPadOS 27+, AirPlay Screen Mirroring reports `UIScreen.screens.count == 1` and `connectedScenes.count == 1` until the app registers a `UISceneAccessory.externalNonInteractive(sceneConfiguration:)` on its primary `.windowApplication` `UIViewController`; availability is observed via `UISceneAccessoryRegistration.isAvailable` (`withObservationTracking`) and external display presentation is activated by setting `registration.isEnabled = true` in `openProjectorView(_:)`. Legacy `UIWindowScene` / secondary `UIScreen` (`legacyExternalWindow` / `NonInteractiveExternalWindow`) fallback paths remain active for iPadOS 17–26, strictly excluding all `.windowApplication` screens and `UIScreen.main`, and tearing down `legacyExternalWindow` cleanly when `ExternalDisplaySceneDelegate` connects a native external scene.

### ~~GOT-006: Unsynchronized RTOS Callbacks, BLE `delay(10)`, Unbuffered RX `onWrite` (> 20 B) & 500 ms Wake Delay~~ *([`TD-006`](../technical-debt.md), [`TD-008`](../technical-debt.md) Resolved)*
- **Where:** `firmware-receiver/src/{espnow_transport,ble_nus,main}.cpp`, `firmware-button-box/src/main.cpp`
- **Resolution:** Receiver callbacks enqueue into FreeRTOS queues (`espNowRxQueue`, `bleRxQueue`, `bleTxQueue`) drained in `loop()`, `BLEDevice::setMTU(247)` is configured with `\n`-framed `bleAccumBuf[128]` RX buffering and non-blocking `>= 4 ms` TX pacing, and `firmware-button-box` decouples ESP-NOW callbacks via `espNowRxQueue` / `espNowTxAckQueue` while skipping `delay(500)` on `ESP_SLEEP_WAKEUP_GPIO`.

### ~~GOT-007: First Unconfigured Button Box Receives `box_id = 0`~~ *([`TD-002`](../technical-debt.md), [`TD-008`](../technical-debt.md) Resolved)*
- **Where:** `firmware-receiver/src/device_registry.cpp`, `firmware-button-box/include/main.h`, `firmware-button-box/src/main.cpp`
- **Resolution:** `registerDevice()` allocates strictly in `1..MAX_DEVICES`, `loadRegistry()` purges legacy `act_0` NVS keys, unused `BOX_HARDWARE_ID` was removed from `firmware-button-box/include/main.h`, and `goToSleep()` comment was corrected to `BUTTON_PIN / GPIO 3`.

### ~~GOT-008: `UNREGISTER` Exhausts `registry[10]` Slots & Leaks the 20-Peer ESP-NOW Hardware Table~~ *([`TD-007`](../technical-debt.md) Resolved)*
- **Where:** `firmware-receiver/src/device_registry.cpp`, `firmware-receiver/src/espnow_transport.cpp`
- **Resolution:** `ensureDeviceSlot()` reuses inactive `registry[]` slots, `unregisterDevice()` / `resetAllDevices()` remove all per-box NVS keys, and `removePeer()` calls `esp_now_del_peer()` on unregister, reset, and MAC updates.

### ~~GOT-009: Physical `"Identify Button"` (`onProbe`) UI Control Is Gated by `isTestMode`~~ *(Resolved)*
- **Where:** `host-app/src/components/DeviceCard.tsx`
- **Resolution:** `DeviceCard` computes `canProbe = isConnected || isTestMode`, exposing `probeButton` (`PROBE:<box_id>`) during live hardware setup whenever the hub is connected as well as in Test Mode.

### GOT-010: Desktop Main Window Close Hides to macOS System Tray (`app.exit(0)` on Tray Quit)
- **Where:** `host-app/src-tauri/src/lib.rs:197-200`, `host-app/src-tauri/src/lib.rs:226-235`
- **Pitfall:** `on_window_event` intentionally intercepts `CloseRequested` on `window.label() == "main"` (`api.prevent_close()` + `window.hide()`) so closing the primary window keeps Quest Hub resident in the macOS menu-bar tray while secondary windows (such as `"projector"`) close cleanly. Use the tray `"quit"` menu item (`app.exit(0)` at `lib.rs:199`) when testing full process shutdown rather than clicking the red close button.

### ~~GOT-011: Remaining Unlocalized Raw Russian Seeds Despite Strict `TranslateFn`~~ *([`TD-013`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/i18n/index.ts`, `host-app/src/modes/guessPicture/defaults.ts`
- **Resolution:** `TranslateFn` is strictly `(key: TranslationKey) => string`, EN/RU key parity is enforced by `useI18n.test.ts`, and `GuessPicture` default sets/items resolve localized titles via `tr(...)` in `defaults.ts`.

### GOT-012: Xcode DerivedData `debug-iphoneos` vs `release-iphoneos` & Hardcoded Node Path in `project.yml`
- **Where:** `firmware/receiver/src/espnow_transport.cpp` *(legacy `host-app/` `release-ipad` skill removed in Phase 1)*
- **Pitfall:** `npx tauri ios run` outputs to `DerivedData/.../Build/Products/debug-iphoneos/`, whereas `npx tauri ios build` outputs to `release-iphoneos/` — always check bundle `mtime` before `devicectl` install. Also `project.yml:113` prepends `$HOME/.nvm/versions/node/v24.14.0/bin` in Xcode's `Build Rust Code` phase.

### ~~GOT-013: `GuessPicture` Never Calls `savePictureSets()` on Edits & Duplicate `useEffect` Overwrites `activeItems`~~ *([`TD-004`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/modes/guessPicture/index.ts`, `host-app/src/modes/guessPicture/usePictureCatalogActions.ts`, `host-app/src/lib/exportJson.ts`
- **Resolution:** `guessPicture/index.ts` hydrates via `loadPictureSets()`, debounces `savePictureSets()` (`250 ms`) after mutations/imports, builds `activeItems` from a single effect, clears `isLockedOut` on stage advance after all-team miss, and delegates JSON export to `exportJsonFile()` (iOS Web Share / File System Access / delayed Blob URL revocation).

### ~~GOT-014: Compounded `4.0x` Projector Double-Zoom & 10 Hz Base64 Sync~~ *([`TD-005`](../technical-debt.md) Resolved; slim sync active)*
- **Where:** `host-app/src/components/App/ProjectorApp.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/modes/guessPicture/index.ts`
- **Resolution:** `ProjectorApp.tsx` scales exclusively via root `document.documentElement.style.fontSize = "${(synced.projectorZoom || 2) * 100}%"` (with no compounded `transform: scale`), `ProjectorView.tsx` uses `w-full`, and `GuessPicture` emits slim `GuessPictureSyncState` (`v: 2`).

### ~~GOT-015: React 19 Batched `setMoleScore` Breaks `WhackMole` Score Limit + Impure `setState` Updaters~~ *([`TD-010`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/modes/*/index.ts`, `host-app/src/hooks/teams/useSessionTeams.ts`
- **Resolution:** `useLatest` refs + synchronous `localStorage` writes and hardware/audio side effects were moved outside `setState` updaters across all 6 reflex modes, `guessMovie`, `guessPicture`, and `useSessionTeams.ts` (`saveSessionTeams`, `updateSessionTeamsFunctional`).

### ~~GOT-016: `Elimination` Plays `FalseStart` Siren on Valid Green `GO` & Silent on Real False Starts~~ *([`TD-010`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/modes/elimination/index.ts`
- **Resolution:** `elimination/index.ts` plays `SoundEffectType.RoundStart` when transitioning to green `GO` (`RoundStatus.Active`) and `SoundEffectType.FalseStart` on early presses during `RoundStatus.Waiting`.

### ~~GOT-017: `GuessMovie` Premature `isLockedOut` Reset & Stopwatch Interval Thrashing~~ *([`TD-010`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/modes/guessMovie/index.ts`, `host-app/src/modes/guessPicture/index.ts`, `host-app/src/hooks/session/useModeSwitch.ts`
- **Resolution:** `GuessMovie.handleIncorrect` preserves prior team lockouts across stages until all teams miss, both trivia stopwatches anchor on `Date.now() - elapsedMsRef.current` without `elapsedTimeMs` in effect dependencies, and `useModeSwitch.ts` calls `serialReceiver.restoreStandby()` on mode switches.

### ~~GOT-018: `SoundEngine` `audioBufferCache` Key Mismatch, Disconnected `lfoGain` & `previewGain` Leak~~ *([`TD-011`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/services/soundEngine.ts`, `host-app/src/services/sound/packs/cartoonFun.ts`, `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `firmware-receiver/src/main.cpp`
- **Resolution:** `soundEngine.ts` (`356`L) keys `audioBufferCache` by `override:${type}`, disconnects `previewGain` after `previewSfx`, and delegates synth packs to `services/sound/packs/*.ts`; `GeneralSettingsModal.tsx` (`94`L) and `firmware-receiver/src/main.cpp` (`49`L) were split below the 800-line ceiling.

### ~~GOT-019: Arrow-Key & Space Token Mismatch Between `keybinding-input.tsx` and `macros.rs`~~ *([`TD-003`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/components/ui/composite/keybinding-input.tsx`, `host-app/src-tauri/src/macros.rs`
- **Resolution:** `KeybindingInput` normalizes `" "` → `"SPACE"` and `"ArrowUp"`..`"ArrowRight"` → `"ARROWUP"`..`"ARROWRIGHT"`, matching `parse_key_token` in `macros.rs`.

### GOT-020: `applyStageRankingPoints` Partial Wiring (`SharedTeamRotation` Wired; `DedicatedPerTeam` & `recordTeamStats` Unwired)
- **Where:** `host-app/src/components/RoundControlCenter.tsx:20`, `host-app/src/hooks/session/useStageTurnRecorder.ts:40-167`, `host-app/src/components/RoundControlCenter/StageLeaderboardModal.tsx:33-36`, `host-app/src/hooks/teams/useStageScoring.ts:34-75`, `host-app/src/hooks/useTeamManager.ts:40`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx:85-91`
- **Pitfall:** `RoundControlCenter.tsx:20` mounts `useStageTurnRecorder`, which calls `recordStageTurnResult` for `SharedTeamRotation` turns (`PressAll`, `WhackMole`, `ColorMatch`, `Simon`, and `HotPotato` when configured as `SharedTeamRotation`) so operators can finalize standings via `finalizeStageRankings` in `StageLeaderboardModal.tsx:34` (`applyStageRankingPoints` in `useStageScoring.ts`) and see `TeamTurnBanner`'s `hasScoreRecorded` checkmark (`✓`). However, `DedicatedPerTeam` modes (`FirstWin`, `FastestFinger`, `Elimination`) do not feed `stageLeaderboard` / `applyStageRankingPoints`, and `recordTeamStats` (`useTeamManager.ts:40`) remains unwired across all modes.

### ~~GOT-021: Playwright E2E Coverage Pending~~ *([`TD-012`](../technical-debt.md), [`TD-015`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src-tauri/tauri.conf.json`, `host-app/src/lib/jsonValidators.ts`, `host-app/playwright.config.ts`, `host-app/e2e/`
- **Resolution:** Explicit Tauri CSP + `jsonValidators.ts` are active alongside `22` Vitest files (`150` tests) and `4` Playwright E2E specs (`host-app/e2e/*.spec.ts`, `npm run test:e2e`, `20` cases across `desktop` `1280×800` and `ipad` `1024×768`).

### GOT-022: `useLatest` Requires `useInsertionEffect` & Inclusion in ESLint Dependency Arrays
- **Where:** `host-app/src/hooks/infra/useLatest.ts:8-14`, `host-app/src/hooks/infra/useEventCallback.ts:11-12`, `host-app/src/hooks/infra/useGlobalHotkeys.ts:19-49`, `host-app/src/hooks/projector/useProjectorBroadcaster.ts:14-89`, `host-app/src/modes/guessMovie/index.ts:115-119`, `host-app/src/modes/guessPicture/index.ts:154-157`
- **Pitfall:** Writing `ref.current = value` during render violates React 19 concurrent rendering rules (`react-hooks/refs`), so `useLatest` updates `ref.current` inside `useInsertionEffect`. Because `useLatest` returns a `RefObject<T>` (stable identity across renders) rather than a raw `useRef` recognized by `eslint-plugin-react-hooks`, omitting the returned ref from `useEffect`/`useCallback` dependency arrays triggers `react-hooks/exhaustive-deps` warnings — always include it in the dependency array (remaining callbacks/effects in `guessMovie/index.ts` and `guessPicture/index.ts` still carry 21 such warnings).

### GOT-023: Domain Context Providers Require `ToastProvider` Inside `I18nProvider` in Test Harnesses
- **Where:** `host-app/src/contexts/ToastContext.tsx:41-47`, `host-app/src/hooks/useSoundEffects.ts:10-35`, `host-app/src/contexts/ConnectionContext.tsx`, `host-app/src/contexts/DevicesContext.tsx`, `host-app/src/contexts/TeamsContext.tsx`, `host-app/src/contexts/GameSessionContext.tsx`
- **Pitfall:** `UI-T-062` wired `useToast()` into `useSoundEffects` and domain action hooks, so test harnesses mounting `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, or `GameSessionProvider` without `<I18nProvider><ToastProvider>...</ToastProvider></I18nProvider>` throw a missing-provider error at render time.

### GOT-024: `DevicesProvider` + `userEvent` Pointer Events Trigger `SoundEngine.unlock()` (`AudioContext` Missing in `jsdom`)
- **Where:** `host-app/src/services/soundEngine.ts:64-85`, `host-app/src/contexts/DevicesContext.tsx:8`, `host-app/src/test/teamColorPicker.test.tsx:6-11`, `host-app/src/test/setup.ts:1-17`
- **Pitfall:** Importing `soundEngine` (including transitively via `DevicesProvider`) registers `window` `pointerdown`/`keydown`/`touchstart` listeners (`soundEngine.ts:74-76`) that call `unlock()` → `ensureContext()` → `new AudioCtx()` (`soundEngine.ts:84`). Because `jsdom` does not implement `AudioContext` (and `setup.ts` only mocks `@tauri-apps/api/*`), Vitest component tests dispatching `userEvent` pointer/keyboard interactions inside `DevicesProvider` throw unless `@/services/soundEngine` is mocked (as in `teamColorPicker.test.tsx:6-11`).

### GOT-025: `ProjectorApp` `StorageEvent` vs. 100 ms `BroadcastChannel` Throttle Race
- **Where:** `host-app/src/components/App/ProjectorApp.tsx:27-46`, `host-app/src/hooks/projector/useProjectorBroadcaster.ts:14-89`, `host-app/src/test/themeContext.test.tsx:91-117`
- **Pitfall:** On desktop, same-origin `StorageEvent` updates `storedTheme` and `storedLanguage` inside `ProjectorApp` synchronously, before `useProjectorBroadcaster`'s 100 ms trailing-edge `BroadcastChannel` message arrives. A naive `useEffect([synced.theme, storedTheme, setTheme])` sees the mismatch and writes the stale `synced.theme` back to `localStorage`, silently reverting the toggle. Always read `storedTheme`/`storedLanguage` via `useLatest` and gate `setTheme`/`setLanguage` with `lastAppliedThemeRef` / `lastAppliedLanguageRef` (`ProjectorApp.tsx:27-46`) so only newly received `STATE_SYNC` transitions mirror into local context.

### GOT-026: `.dark { --destructive: #7f1d1d }` Is a Dark Fill Token, Not a Foreground Text Token
- **Where:** `host-app/src/index.css:47,77`, `host-app/src/components/ui/primitives/button.tsx:21-24`, `host-app/src/components/ui/primitives/alert.tsx:11-12`, `host-app/src/components/ui/primitives/badge.tsx:14-15`
- **Pitfall:** In `.dark`, `--destructive` is `#7f1d1d` (`red-900`, intended as a solid dark red fill behind `#fef2f2` `--destructive-foreground`), while `:root` light mode uses `#dc2626`. Applying `text-destructive` over `bg-destructive/15` drops contrast to `1.82:1` in Dark Theme and `3.77:1` in Light Theme (`UX-010`). Tinted destructive surfaces (buttons, alerts, badges, trash icon hovers) must use explicit dual-theme high-contrast red utilities (`bg-red-500/10 text-red-700 border-red-500/30 dark:bg-red-500/15 dark:text-red-400`).

### ~~GOT-027: `npm install` in `host-app/` Requires `--legacy-peer-deps` (`eslint@10` vs `eslint-plugin-jsx-a11y@6`)~~ *(Resolved)*
- **Where:** `host-app/package.json:56-58`, `host-app/package-lock.json`
- **Resolution:** `eslint` is pinned to `^9.39.5` (matching `eslint-plugin-jsx-a11y@^6.10.2`'s `eslint@^3..^9` peer dependency alongside `eslint-plugin-react-hooks@^7.1.1` and `@babel/eslint-parser@^8.1.2`), and the unused `typescript-eslint` dependency (superseded by `@babel/eslint-parser` per [ADR-018](decisions.md#adr-018)) was removed. Plain `npm install` and `npm ci` in `host-app/` resolve cleanly without `--legacy-peer-deps` or `--force`.

### GOT-028: Button Box `min_spiffs.csv` One-Time USB Migration, `IDLE0` TWDT `.idle_core_mask = 0`, and Prebuilt Bootloader Rollback
- **Where:** `firmware-button-box/platformio.ini:16`, `firmware-button-box/src/main.cpp:57-74`, `firmware-button-box/src/ota_mode.cpp:80-97`, `firmware-button-box/src/ota_mode.cpp:176-196`, `firmware-receiver/src/serial_protocol.cpp:1-790`
- **Pitfall:** (1) Switching `firmware-button-box/platformio.ini:16` to `board_build.partitions = min_spiffs.csv` (dual `1.9 MB` OTA partitions) changes the flash partition table, so each ESP32-C3 button box **must be USB-flashed once** (`pio run -t upload`) before SoftAP OTA can ever flash an `.bin` over Wi-Fi. (2) On single-core ESP32-C3 (`Arduino` / ESP-IDF 5.x), subscribing `IDLE0` to the `10 s` panic-mode Task Watchdog can starve `IDLE0` and reset mid-OTA during sustained SoftAP uploads where `UPLOAD_FILE_WRITE` only calls `esp_task_wdt_reset()` for `loopTask` — keep `.idle_core_mask = 0` in `initWatchdog()` (`main.cpp:61`) alongside `delay(1)` yields (`main.cpp:238`, `ota_mode.cpp:195`). (3) `confirmOtaBootValid()` (`ota_mode.cpp:89-97`) calls `esp_ota_mark_app_valid_cancel_rollback()`, but standard prebuilt `arduino-esp32` bootloaders ship with `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE` disabled (`isOtaPendingVerify()` returns `false` and `UPSTREAM_FLAG_OTA_PENDING` stays `0`); automatic bootloader rollback requires a custom rollback-enabled bootloader, while manual `10 s` offline-hold SoftAP recovery remains available as long as `setup()` reaches `loop()`. (4) `firmware-receiver/src/serial_protocol.cpp` is at `790` lines — split command handlers before adding new commands.

### GOT-029: iPadOS `<input type="file">` Requires Synchronous `.click()` Inside User Gesture
- **Where:** `host-app/src/components/QuizManager/QuizMediaPicker.tsx:96-102`, `host-app/src/components/QuizManager/QuizMediaPicker.tsx:146-164`
- **Pitfall:** Awaiting Tauri IPC (such as `pick_and_import_quiz_media`) before falling back to `fileInputRef.current?.click()` loses WebKit's transient user-gesture activation on iPadOS, causing `<input type="file">` to be silently blocked. Always branch on `usePlatform()` (`if (!isTauri || isIos)`) and call `fileInputRef.current?.click()` synchronously inside the `onClick` handler (`QuizMediaPicker.tsx:96-100`).

### GOT-030: Swift `externalWebView` Bypasses Tauri's Protocol Registry (Requires `QuizMediaSchemeHandler`)
- **Where:** `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager+WebViewBridge.swift:66-72`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizMediaSchemeHandler.swift:35-120`, `host-app/src-tauri/src/lib.rs:133-136`
- **Pitfall:** Registering `qhmedia` on `tauri::Builder` (`lib.rs:133-136`) only serves the main Tauri `WKWebView`. The standalone iPadOS projector `WKWebView` created in `makeConfiguredExternalWebView()` (`ExternalDisplayManager+WebViewBridge.swift:66-72`) has its own `WKWebViewConfiguration` and cannot resolve `qhmedia://` (nor autoplay video/audio inline) unless `config.setURLSchemeHandler(QuizMediaSchemeHandler.shared, forURLScheme: "qhmedia")`, `allowsInlineMediaPlayback = true`, and `mediaTypesRequiringUserActionForPlayback = []` are explicitly configured on it.

### GOT-031: Mode Unmount Cleanups Must Not Send Async `restoreStandby()` (`useModeSwitch` Race)
- **Where:** `host-app/src/modes/quiz/useQuizHardwareBridge.ts:41-46`, `host-app/src/lib/quizHardwareSync.ts:187-190`, `host-app/src/hooks/session/useModeSwitch.ts:51-89`
- **Pitfall:** Calling an unawaited `syncResetToStandby()` inside a mode hook's `useEffect` unmount cleanup races against `useModeSwitch` (`useModeSwitch.ts:54-75`) when switching to another mode (overwriting newly set `DedicatedPerTeam` LEDs back to standby colors, and also firing on React 19 `StrictMode` double-mount). Let `useModeSwitch` own exit `restoreStandby()` + `reapplyStandbyColors()`, and have mode unmount cleanups call synchronous `controller.invalidateEpoch()` only (`useQuizHardwareBridge.ts:41-46`).

### GOT-032: `CONFIG_BOX` / `CONFIG_ALL` Overwrite Hub NVS `standby_*` (`SET_COLOR` for Transient Highlights)
- **Where:** `firmware-receiver/src/serial_protocol.cpp:165-189`, `firmware-receiver/src/serial_protocol.cpp:211-233`, `firmware-receiver/src/serial_protocol.cpp:480-509`, `host-app/src/lib/quizHardwareSync.ts:340-346`, `host-app/src/lib/quizHardwareSync.ts:421-429`
- **Pitfall:** On the Receiver Hub, `CONFIG_BOX` (`serial_protocol.cpp:187`) and `CONFIG_ALL` (`serial_protocol.cpp:231`) overwrite `dev.standby_r/g/b` in NVS, whereas `SET_COLOR` (`serial_protocol.cpp:480-509`) updates transient RGB/animation without touching NVS standby defaults. Use `serialReceiver.setColor(...)` for transient mid-round updates such as `Choice` multi-select LED toggles (`quizHardwareSync.ts:340-346`), and always follow `serialReceiver.restoreStandby()` with `reapplyStandbyColors()` (`quizHardwareSync.ts:421-429`, `useModeSwitch.ts:54-55`) so host lighting preferences are restored.

### GOT-033: Colored `Button variant="primary"` CTAs Need `dark:text-white` & UI Gate / Vite Cache Pitfalls
- **Where:** `host-app/src/components/ui/primitives/button.tsx:13-14`, `host-app/src/components/modes/quiz/QuizStagePanel.tsx:219-225`, `host-app/src/components/PictureManager/PictureForm.tsx:130`, `host-app/src/components/MovieManager/MovieForm.tsx:157` *(UI gates script removed with `host-app/` in Phase 1)*
- **Pitfall:** (1) `buttonVariants` (`button.tsx:13-14`) sets `dark:text-zinc-950` on `variant="primary"`, so adding a dark colored fill (`bg-indigo-600`, `bg-emerald-700`, `bg-cyan-700`, `bg-rose-700`) with only `text-white` yields dark-on-dark contrast in Dark Theme — always add explicit `dark:text-white`. (2) `./scripts/check-ui-gates.sh:60-62` (`G5_type_escape`) scans all non-test `.ts/.tsx` lines **including comments** for `: any`, and `G3_direct_storage` (`48-51`) requires `@/lib/storage` instead of `localStorage.*`. (3) After adding new i18n locale modules (`host-app/src/i18n/{en,ru}/quiz.ts`), Vite's dev HMR cache can serve stale translation keys until `en/quiz.ts`, `ru/quiz.ts`, and `host-app/src/i18n/index.ts` are touched or Vite restarts.

### GOT-034: `< lg` Split-View Collapse in `flex-col lg:flex-row` Fullscreen Modals (`UX-029`)
- **Where:** `host-app/src/components/QuizManager/quiz-program-manager-modal.tsx:218-238`, `host-app/src/components/QuizManager/SlideListPanel.tsx:93`, `host-app/src/components/MovieManager/MoviesTab.tsx:44-51`, `host-app/src/components/PictureManager/PictureGrid.tsx:24`
- **Pitfall:** Putting `min-h-0 flex-1 overflow-y-auto` unconditionally on a `flex-col lg:flex-row` child collapses the list pane to `0 px` height below `lg` (`< 1024 px`, e.g., iPad Split View `700×768`) when the sibling form consumes the vertical flex budget. Scope internal split-pane scrolling to `lg:` (`lg:min-h-0 lg:flex-1 lg:overflow-y-auto`, with `max-h-72 lg:max-h-none` on `SlideListPanel.tsx:93`) and let the outer `TabsContent` scroll vertically below `lg` (`overflow-y-auto lg:overflow-hidden`).

### GOT-035: Playwright `.filter({ has })` Must Not Nest `dialog`-Anchored Locators
- **Where:** `host-app/e2e/quiz-mode.spec.ts:119-121`
- **Pitfall:** In Playwright, nesting a locator anchored to a root `dialog` inside a child `locator.filter({ has })` breaks relative element matching; pass a page- or container-rooted sub-locator (such as `projectorPage.locator("div.z-30").filter({ has: projectorPage.getByRole("heading", { name: /Leaderboard/i }) })`) rather than mixing cross-container anchors.

### GOT-036: Tailwind v4 `font-sans` Overrides Ancestor `style={{ fontFamily }}` in Customizable Views
- **Where:** `host-app/src/components/modes/quiz/presenter-view.tsx:240`, `host-app/src/components/modes/quiz/QuizOptionGrid.tsx:77`, `host-app/src/components/modes/quiz/QuizPodiumView.tsx:22,89,97`
- **Pitfall:** Applying Tailwind v4's `font-sans` class on child paragraphs, badges, or cards overrides any inherited `style={{ fontFamily: activeFontCss }}` set on an ancestor (`presenter-view.tsx:240`). Omit `font-sans` on customizable slide text inside `PresenterView`, `QuizOptionGrid`, and `QuizPodiumView` so `slide.font` / `program.defaultFont` propagates cleanly, while intentionally keeping `font-mono tabular-nums` on HUD badges, option letters (`QuizOptionGrid.tsx:77`), scores, and countdown timers.

### GOT-037: Post-`npm install` Vite `504 Outdated Optimize Dep` on Running Dev Server
- **Where:** `host-app/package.json:18-44`, `host-app/vite.config.ts`
- **Pitfall:** Installing new npm dependencies (such as `@fontsource*` font packages) while `npm run dev` is already running causes Vite's dependency pre-bundler to serve HTTP `504 Outdated Optimize Dep` for dynamic imports (`await import("fflate")` in `quizBundle.ts`). Always `touch host-app/vite.config.ts` and wait ~3 s for Vite to restart/re-optimize before running Playwright E2E against `:1420`.

### GOT-038: Bundled `@fontsource*` Offline Cyrillic Subsets & Wide Bitmap Font Sizing (`Press Start 2P`)
- **Where:** `host-app/src/index.css:2-28`, `host-app/src-tauri/tauri.conf.json:21`, `host-app/src/components/QuizManager/SlideFontPicker.tsx:66-79`
- **Pitfall:** (1) `@fontsource-variable/*` (`20`) and `@fontsource/*` (`7`) packages imported in `index.css:2-28` bundle offline `unicode-range` `.woff2` subsets (including Cyrillic `U+400-45F`, zero startup decode cost until rendered, permitted by `font-src 'self' data:;` in `tauri.conf.json:21`). (2) Wide pixel/bitmap fonts like `QuizFontFamily.PressStart2P` overflow compact specimen tiles at `text-base`, so `FontSpecimenTile` (`SlideFontPicker.tsx:68-74`) must combine `overflow-hidden` with `text-xs` when `font === QuizFontFamily.PressStart2P`.

_Last curated: 2026-11-29 (Added GOT-036..GOT-038 for Quiz 28-font QuizFontFamily & Vite dep re-opt)_
