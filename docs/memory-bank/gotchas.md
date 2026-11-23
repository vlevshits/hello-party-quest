# Gotchas, Pitfalls & Non-Obvious Invariants (`GOT-NNN`)

Verified against current source code with exact `file:line` citations and cross-linked to [docs/technical-debt.md](../technical-debt.md) (`TD-001`..`TD-015`) and [docs/reviews/2026-11-11-full-codebase-review.md](../reviews/2026-11-11-full-codebase-review.md). Never renumber entries; strike resolved items (`~~GOT-00X~~ — fixed in <commit>`).

---

### GOT-001: `saveHotkey` Invokes `"set_hotkey"` Mismatch & Rust Fires Enigo Keystrokes in All 11 Modes ([`TD-003`](../technical-debt.md))
- **Where:** `host-app/src/hooks/useButtonBox.ts:389` vs `host-app/src-tauri/src/serial.rs:174`, `host-app/src-tauri/src/serial.rs:206-237`, `host-app/src-tauri/src/lib.rs:138`
- **Pitfall:** `useButtonBox.saveHotkey` calls `invoke("set_hotkey", { boxId, hotkey })`, whereas Rust registers `update_hotkey_map`, rejecting every custom hotkey save. Worse, `handle_serial_line` (`serial.rs:206-237`) unconditionally fires `macros::trigger_macro` (falling back to digits `'0'..'9'` for unmapped boxes `0..9`) on every physical press across **all 11 modes** instead of gating to `OperatingMode.Simple`.

### GOT-002: Locked Boxes Force Solid Red `(255,0,0)` on Hardware & `LOCK`/`UNLOCK`/`SET_ANIM` Overwrite NVS Standby Colors ([`TD-001`](../technical-debt.md))
- **Where:** `firmware-receiver/src/main.cpp:510-535`, `firmware-receiver/src/main.cpp:689-721`, `firmware-receiver/src/main.cpp:978-989`, `firmware-button-box/src/main.cpp:261-275`, `firmware-button-box/src/main.cpp:308-311`
- **Pitfall:** `sendConfigToBox` on the hub only ever transmits `packet.command = 2` (`LOCK`) or `3` (`UNLOCK`). On the button box, `command == 2` skips updating `ledR`/`ledG`/`ledB`/`animMode` and renders solid red `CRGB(255, 0, 0)` whenever `isLocked` is true — turning locked boxes bright red during `PROBE` (`0,0,0`), `SOLO_ACTIVE` (`0,0,0`), `PAUSE_ALL` (`60,45,10` amber), and `HIGHLIGHT_WINNER`. In addition, calling `LOCK`/`UNLOCK`/`SET_ANIM` after a temporary stage override calls `saveDevice(idx)`, overwriting persistent standby RGB in NVS.

### GOT-003: macOS `enigo` Crashes (`SIGTRAP` / `SIGABRT`) Without Raw Carbon Keycodes & `AXIsProcessTrusted()`
- **Where:** `host-app/src-tauri/src/macros.rs:15-60`, `host-app/src-tauri/src/serial.rs:220-237`, `host-app/src-tauri/src/serial.rs:255-263`
- **Pitfall:** Calling `enigo::Key::Layout(char)` from background threads (`serialport` reader thread or Tokio BLE task) invokes macOS `TISCopyCurrentKeyboardInputSource` off the main queue and crashes with `SIGTRAP`/`EXC_BREAKPOINT`. `char_to_key` maps ASCII `[a-z0-9]` to raw Carbon keycodes (`Key::Raw`), and `trigger_macro` must remain gated by `has_accessibility_permission()` (`AXIsProcessTrusted()`).

### GOT-004: BLE & Serial Reconnect Races + `task_handle.abort()` Requirement ([`TD-009`](../technical-debt.md))
- **Where:** `host-app/src-tauri/src/ble.rs:88-99`, `host-app/src-tauri/src/ble.rs:147-215`, `host-app/src-tauri/src/ble.rs:227-233`, `host-app/src-tauri/src/serial.rs:60`, `host-app/src-tauri/src/serial.rs:97-121`
- **Pitfall:** Disconnecting CoreBluetooth (`btleplug`) without `s.task_handle.abort()` leaks the `CBPeripheral` notification stream. In addition, `connect_ble_device` spawns its notification listener (`ble.rs:147`) and async `subscribe()` (`:149`) *before* storing `Some(BleSession)` (`:207`) and without awaiting prior `p.disconnect()` (`:91-93`), risking missed `LIST_DEVICES` responses or premature listener exit; similarly, `serial.rs:97-120` checks shared `state.port` instead of a per-session stop flag across a synchronous `150 ms` sleep (`:60`).

### GOT-005: iOS `ExternalDisplayManager` Main-Thread UIKit, Hot-Plug Bridge & `WeakScriptMessageHandler` ([`TD-009`](../technical-debt.md))
- **Where:** `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:4-15`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:28-30`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:58-63`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:92-99`, `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift:273-284`, `host-app/src/hooks/projector/syncChannel.ts:48-67`, `host-app/src/hooks/projector/useProjectorReceiver.ts:78-84`
- **Pitfall:** `WKUserContentController` retains handlers and throws if `projectorSync`/`requestProjectorSync` are registered twice (`WeakScriptMessageHandler` + remove-before-add required), and iOS `file://` `WKWebView`s require the WebKit `postMessage` bridge alongside `BroadcastChannel`. Note also `quest_hub_has_external_display()` (`:28-30`) currently reads `UIScreen` off the main thread, `screenDidConnect` (`:58-63`) omits `attachBridgeToMainWebView()`, and assigning `UIButton.Configuration.plain()` at `:283` clobbers prior button title/colors.

### GOT-006: Unsynchronized RTOS Callbacks, BLE `delay(10)`, Unbuffered RX `onWrite` (> 20 B) & 500 ms Wake Delay ([`TD-006`](../technical-debt.md), [`TD-008`](../technical-debt.md))
- **Where:** `firmware-receiver/src/main.cpp:27-35`, `firmware-receiver/src/main.cpp:62-81`, `firmware-receiver/src/main.cpp:290`, `firmware-receiver/src/main.cpp:329-369`, `firmware-button-box/src/main.cpp:39`, `host-app/src-tauri/src/ble.rs:244-249`
- **Pitfall:** On the hub, `onDataRecv` (Wi-Fi Core 0), `MyRxCallbacks::onWrite` (BLE task), and `loop()` (Core 1) mutate `registry[]` and NVS without locks, while `broadcastOutput` blocks `delay(10)` per BLE line. Furthermore, `BLEDevice::setMTU(247)` is never called (`:290`) and `MyRxCallbacks::onWrite` (`:62-81`) uses a local `inputBuffer` without waiting for `\n`, splitting BLE commands > 20 bytes on default 23-byte MTU. On the button box, `setup()` runs an unconditional `delay(500)` (`firmware-button-box/src/main.cpp:39`) even on `ESP_SLEEP_WAKEUP_GPIO` button wake-ups.

### GOT-007: First Unconfigured Button Box Receives `box_id = 0` ([`TD-002`](../technical-debt.md))
- **Where:** `firmware-button-box/include/main.h:9-12`, `firmware-button-box/src/main.cpp:14`, `firmware-button-box/src/main.cpp:297`, `firmware-button-box/src/main.cpp:444`, `firmware-receiver/src/main.cpp:912-918`
- **Pitfall:** Factory-new boxes boot with `boxId = 0` (`BOX_HARDWARE_ID` in `main.h:12` is unused). Against an empty hub registry, `registerDevice(mac, 0)` sees `findDeviceIndex(0) == -1` (`false`) and assigns `assigned_id = 0`, which the box ignores (`packet.assigned_id != 0` at `firmware-button-box/src/main.cpp:297`) while the hub persists `BOX_ID:0`. Also `goToSleep()` has a stale `GPIO 9` comment at `firmware-button-box/src/main.cpp:444` (`BUTTON_PIN` is `GPIO 3`).

### GOT-008: `UNREGISTER` Exhausts `registry[10]` Slots & Leaks the 20-Peer ESP-NOW Hardware Table ([`TD-007`](../technical-debt.md))
- **Where:** `firmware-receiver/src/main.cpp:837-858`, `firmware-receiver/src/main.cpp:873-884`, `firmware-receiver/src/main.cpp:921`, `firmware-receiver/src/main.cpp:969-976`
- **Pitfall:** `UNREGISTER:<id>` sets `registry[idx].active = false` without compacting `registry[]` or reusing inactive slots in `registerDevice()` (`deviceCount < MAX_DEVICES` at `:921`), leaves orphan `r_`/`g_`/`b_`/`lock_` NVS keys, and never calls `esp_now_del_peer()` (exhausting ESP-IDF's 20-peer table after repeated re-pairings).

### ~~GOT-009: Physical `"Identify Button"` (`onProbe`) UI Control Is Gated by `isTestMode`~~ *(Resolved)*
- **Where:** `host-app/src/components/DeviceCard.tsx:137`, `host-app/src/components/DeviceCard.tsx:190-202`
- **Resolution:** `DeviceCard` now computes `canProbe = isConnected || isTestMode`, exposing `probeButton` (`PROBE:<box_id>`) during live hardware setup whenever the hub is connected as well as in Test Mode.

### GOT-010: Desktop Window Close Hides All Windows to System Tray & Tray Quit Calls `std::process::exit(0)`
- **Where:** `host-app/src-tauri/src/lib.rs:61-64`, `host-app/src-tauri/src/lib.rs:199`, `host-app/src-tauri/src/lib.rs:224-229`
- **Pitfall:** `on_window_event` intercepts `CloseRequested` on **every** desktop window (`main` and `projector`), calling `api.prevent_close()` and `window.hide()`, while tray `"quit"` calls `std::process::exit(0)` (`:199`) instead of `app.exit(0)`, skipping BLE/serial/Enigo cleanup.

### GOT-011: Remaining Unlocalized Raw Russian Seeds Despite Strict `TranslateFn` ([`TD-013`](../technical-debt.md))
- **Where:** `host-app/src/hooks/useI18n.ts:1284`, `host-app/src/components/ui/composite/confirm-dialog.tsx:20-21`, `host-app/src/components/ui/primitives/dialog.tsx:31`, `host-app/src/components/ui/primitives/sheet.tsx:52`, `host-app/src/modes/guessPicture/index.ts:40-92`
- **Pitfall:** `TranslateFn` is strictly typed as `(key: TranslationKey) => string` (`useI18n.ts:1284`, 0 `any` escapes in `G5_type_escape`), and `ConfirmDialog` (`confirm-dialog.tsx:20-21`, requiring `confirmLabel`/`cancelLabel`) plus `DialogContent`/`SheetContent` (`dialog.tsx:31`, `sheet.tsx:52`, accepting `closeLabel?: string`) no longer hardcode `"Confirm"`/`"Cancel"`/`"Close"`. However, `GuessPicture` still seeds hardcoded Russian category/item names (`"Знаменитости"`, `"Животные"`, `"Новая категория"`) regardless of active locale.

### GOT-012: Xcode DerivedData `debug-iphoneos` vs `release-iphoneos` & Hardcoded Node Path in `project.yml`
- **Where:** `.agents/skills/release-ipad/SKILL.md:114-117`, `host-app/src-tauri/gen/apple/project.yml:98`
- **Pitfall:** `npx tauri ios run` outputs to `DerivedData/.../Build/Products/debug-iphoneos/`, whereas `npx tauri ios build` outputs to `release-iphoneos/` — always check bundle `mtime` before `devicectl` install. Also `project.yml:98` prepends `$HOME/.nvm/versions/node/v24.14.0/bin` in Xcode's `Build Rust Code` phase.

### GOT-013: `GuessPicture` Never Calls `savePictureSets()` on Edits & Duplicate `useEffect` Overwrites `activeItems` ([`TD-004`](../technical-debt.md))
- **Where:** `host-app/src/modes/guessPicture/index.ts:221-236`, `host-app/src/modes/guessPicture/index.ts:441-448`, `host-app/src/modes/guessPicture/index.ts:632-641`, `host-app/src/services/pictureStorage.ts:72`, `host-app/src/services/pictureStorage.ts:81`, `host-app/src/services/pictureStorage.ts:88`
- **Pitfall:** `savePictureSets` (`pictureStorage.ts:88`) is never imported or called after initial seed/migration in `loadPictureSets`, so custom categories, uploaded photos, `zoomPoint` edits, and JSON imports vanish on reload. Moreover, a second `useEffect` at `guessPicture/index.ts:226-236` immediately overwrites `rebuildActiveItems()` (`:221-223`), wiping out `secondarySetId`, `randomizeOrder`, and `totalRounds`; stage auto-advance on all-team miss (`:441-445`) leaves `isLockedOut: true`; and `<a download>` + immediate `URL.revokeObjectURL` (`:632-641`, also `host-app/src/hooks/useTeamManager.ts:619-627`) fails in WKWebView.

### ~~GOT-014: Compounded `4.0x` Projector Double-Zoom & 10 Hz Base64 Sync~~ *([`TD-005`](../technical-debt.md) Resolved; slim sync active)*
- **Where:** `host-app/src/components/App/ProjectorApp.tsx:29-39`, `host-app/src/components/ProjectorView.tsx:52,81`, `host-app/src/index.css:147-150`, `host-app/src/modes/guessPicture/index.ts:651-677`
- **Resolution:** `ProjectorApp.tsx` now scales exclusively via root `document.documentElement.style.fontSize = "${(synced.projectorZoom || 2) * 100}%"` (with no compounded `transform: scale` in `index.css` or `ProjectorView.tsx`), resolving `TD-005`; `ProjectorView.tsx` also uses `w-full` and `text-zinc-400` footer contrast (`UX-006`). `GuessPicture` now emits slim `GuessPictureSyncState` (only `currentItem` instead of full `sets`/`activeItems` base64 catalogs).

### GOT-015: React 19 Batched `setMoleScore` Breaks `WhackMole` Score Limit + Impure `setState` Updaters ([`TD-010`](../technical-debt.md))
- **Where:** `host-app/src/modes/whackMole/index.ts:179-203`, `host-app/src/modes/firstWin/index.ts:70-120`, `host-app/src/modes/pressAll/index.ts:107-157`, `host-app/src/modes/hotPotato/index.ts:71-108`, `host-app/src/modes/fastestFinger/index.ts:192-216`, `host-app/src/modes/elimination/index.ts:227-315`
- **Pitfall:** In `whackMole/index.ts:179-196`, `let reachedLimit = false` is mutated inside `setMoleScore((prev) => ...)` (`:180-186`) and read synchronously on `:196`. Because React 19 batches updates inside async Tauri `"button-event"` callbacks after `useButtonBox` enqueues `setBoxes`, `setMoleScore`'s updater is deferred until render — leaving `reachedLimit === false` on `:196` so `moleScoreLimit` never terminates the round. All 6 modes listed also fire `serialReceiver` commands and `soundEngine.playSfx` inside `setRoundStatus` updaters.

### GOT-016: `Elimination` Plays `FalseStart` Siren on Valid Green `GO` & Silent on Real False Starts ([`TD-010`](../technical-debt.md))
- **Where:** `host-app/src/modes/elimination/index.ts:186`, `host-app/src/modes/elimination/index.ts:233-255`
- **Pitfall:** When the countdown finishes and transitions to `RoundStatus.Active` (green `GO` signal), `elimination/index.ts:186` plays `SoundEffectType.FalseStart`, whereas actual early presses during `RoundStatus.Waiting` (`:233-255`) record the `999999` ms penalty silently with no SFX.

### GOT-017: `GuessMovie` Premature `isLockedOut` Reset & Stopwatch Interval Thrashing ([`TD-010`](../technical-debt.md))
- **Where:** `host-app/src/modes/guessMovie/index.ts:373-382`, `host-app/src/modes/guessMovie/index.ts:514-524`, `host-app/src/modes/guessPicture/index.ts:279-296`
- **Pitfall:** `GuessMovie.handleIncorrect` (`guessMovie/index.ts:514-524`) resets `isLockedOut: false` on all other teams whenever advancing stages (`currentStage < 3`), unlocking teams that already missed on Stage 1. Both trivia modes also include `elapsedTimeMs` in their stopwatch `useEffect` dependencies (`guessMovie/index.ts:382`, `guessPicture/index.ts:296`), recreating `setInterval` every tick. (Mode-switch dark LEDs were fixed in `host-app/src/hooks/session/useModeSwitch.ts:44` via `serialReceiver.restoreStandby()`.)

### ~~GOT-018: `SoundEngine` `audioBufferCache` Key Mismatch, Disconnected `lfoGain` & `previewGain` Leak~~ *([`TD-011`](../technical-debt.md) Resolved)*
- **Where:** `host-app/src/services/soundEngine.ts:148,155,193-194,218-237,261-276`, `host-app/src/services/sound/packs/cartoonFun.ts:67-68`, `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `firmware-receiver/src/main.cpp`
- **Resolution:** `soundEngine.ts` (`356` lines) now keys `audioBufferCache` by `cacheKey = override:${type}` and clears `override:` entries on `setCustomFile`/`removeCustomFile`, disconnects `previewGain` after `previewSfx` ends, and delegates synth packs to `host-app/src/services/sound/packs/{tvQuiz,classicArcade,minimalDigital,cartoonFun}.ts` (where `cartoonFun.ts` connects `lfo -> lfoGain -> osc.frequency`). `GeneralSettingsModal.tsx` (`94` lines) delegates to `Settings/tabs/*` and `firmware-receiver/src/main.cpp` (`52` lines) splits into `{ble_nus,device_registry,espnow_transport,serial_protocol}.{h,cpp}` (`TD-011` Resolved).

### ~~GOT-019: Arrow-Key & Space Token Mismatch Between `keybinding-input.tsx` and `macros.rs`~~ — resolved in working tree ([`TD-003`](../technical-debt.md))
- **Where:** `host-app/src/components/ui/composite/keybinding-input.tsx:16-50` vs `host-app/src-tauri/src/macros.rs:65`, `host-app/src-tauri/src/macros.rs:115-120`
- **Resolution:** `KeybindingInput` (`keybinding-input.tsx:16-50`) now normalizes `" "` to `"SPACE"` and `"ArrowUp"`..`"ArrowRight"` to `"ARROWUP"`..`"ARROWRIGHT"`, matching `parse_special_key` (`macros.rs:115-120`). (Note: `trigger_macro` still constructs a fresh `Enigo::new()` per press at `macros.rs:65`.)

### GOT-020: `applyStageRankingPoints` Partial Wiring (`SharedTeamRotation` Wired; `DedicatedPerTeam` & `recordTeamStats` Unwired)
- **Where:** `host-app/src/components/RoundControlCenter.tsx:20`, `host-app/src/hooks/session/useStageTurnRecorder.ts:40-167`, `host-app/src/components/RoundControlCenter/StageLeaderboardModal.tsx:33-36`, `host-app/src/hooks/teams/useStageScoring.ts:34-75`, `host-app/src/hooks/useTeamManager.ts:40`, `host-app/src/components/RoundControlCenter/TeamTurnBanner.tsx:85-91`
- **Pitfall:** `RoundControlCenter.tsx:20` mounts `useStageTurnRecorder`, which calls `recordStageTurnResult` for `SharedTeamRotation` turns (`PressAll`, `WhackMole`, `ColorMatch`, `Simon`, and `HotPotato` when configured as `SharedTeamRotation`) so operators can finalize standings via `finalizeStageRankings` in `StageLeaderboardModal.tsx:34` (`applyStageRankingPoints` in `useStageScoring.ts`) and see `TeamTurnBanner`'s `hasScoreRecorded` checkmark (`✓`). However, `DedicatedPerTeam` modes (`FirstWin`, `FastestFinger`, `Elimination`) do not feed `stageLeaderboard` / `applyStageRankingPoints`, and `recordTeamStats` (`useTeamManager.ts:40`) remains unwired across all modes.

### GOT-021: Playwright E2E Coverage Pending ([`TD-012`](../technical-debt.md), [`TD-015`](../technical-debt.md))
- **Where:** `host-app/src-tauri/tauri.conf.json:21`, `host-app/src/lib/jsonValidators.ts:43-306`, `host-app/package.json:6-15`
- **Pitfall:** `tauri.conf.json:21` now sets an explicit CSP and `jsonValidators.ts` validates imported movie, picture, and roster JSON packs (`imageUrl` schemes and structure). Vitest + RTL (`npm test`, `host-app/src/test/`, `19` files / `136` tests) and ESLint (`npm run lint`) are active, while Playwright E2E tests (`TD-015` remainder) are not yet added.

### GOT-022: `useLatest` Requires `useInsertionEffect` & Inclusion in ESLint Dependency Arrays
- **Where:** `host-app/src/hooks/infra/useLatest.ts:8-14`, `host-app/src/hooks/infra/useEventCallback.ts:11-12`, `host-app/src/hooks/infra/useGlobalHotkeys.ts:19-49`, `host-app/src/hooks/projector/useProjectorBroadcaster.ts:14-89`
- **Pitfall:** Writing `ref.current = value` during render violates React 19 concurrent rendering rules (`react-hooks/refs`), so `useLatest` updates `ref.current` inside `useInsertionEffect`. Because `useLatest` returns a `RefObject<T>` (stable identity across renders) rather than a raw `useRef` recognized by `eslint-plugin-react-hooks`, omitting the returned ref from `useEffect`/`useCallback` dependency arrays triggers `react-hooks/exhaustive-deps` warnings — always include it in the dependency array.

### GOT-023: Domain Context Providers Require `ToastProvider` Inside `I18nProvider` in Test Harnesses
- **Where:** `host-app/src/contexts/ToastContext.tsx:41-47`, `host-app/src/hooks/useSoundEffects.ts:10-35`, `host-app/src/contexts/ConnectionContext.tsx`, `host-app/src/contexts/DevicesContext.tsx`, `host-app/src/contexts/TeamsContext.tsx`, `host-app/src/contexts/GameSessionContext.tsx`
- **Pitfall:** `UI-T-062` wired `useToast()` into `useSoundEffects` and domain action hooks, so test harnesses mounting `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, or `GameSessionProvider` without `<I18nProvider><ToastProvider>...</ToastProvider></I18nProvider>` throw a missing-provider error at render time.

### GOT-024: `DevicesProvider` + `userEvent` Pointer Events Trigger `SoundEngine.unlock()` (`AudioContext` Missing in `jsdom`)
- **Where:** `host-app/src/services/soundEngine.ts:64-85`, `host-app/src/contexts/DevicesContext.tsx:8`, `host-app/src/test/teamColorPicker.test.tsx:6-11`, `host-app/src/test/setup.ts:1-17`
- **Pitfall:** Importing `soundEngine` (including transitively via `DevicesProvider`) registers `window` `pointerdown`/`keydown`/`touchstart` listeners (`soundEngine.ts:74-76`) that call `unlock()` → `ensureContext()` → `new AudioCtx()` (`soundEngine.ts:84`). Because `jsdom` does not implement `AudioContext` (and `setup.ts` only mocks `@tauri-apps/api/*`), Vitest component tests dispatching `userEvent` pointer/keyboard interactions inside `DevicesProvider` throw unless `@/services/soundEngine` is mocked (as in `teamColorPicker.test.tsx:6-11`).

_Last curated: 2026-11-21 (GOT-021 test count sync & GOT-024 SoundEngine jsdom unlock)_
