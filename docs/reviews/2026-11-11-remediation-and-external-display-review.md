# Code Review — Full Remediation & iPadOS Scene-Based External Display

- **Date:** 2026-11-11
- **Reviewer:** `architect-reviewer` (Mode 2 — Code Review)
- **Scope:**
  - **Workstream A:** iPadOS Independent External Display (`UIWindowScene` + `ExternalDisplaySceneDelegate` + SwiftUI `ExternalDisplayView` + `@MainActor @Observable ExternalDisplayManager` + `main.mm` `tao` delegate swizzle + `project.yml` / `Info.plist` scene manifest)
  - **Workstream B:** Remediation of `FW-01..FW-08` (`firmware-receiver/` only; `firmware-button-box/` untouched), `NAT-01..NAT-08`, `FE-01..FE-19`, `SEC-01`, `GOT-009`, `GOT-019`, `GOT-020`, and Rust crate upgrades (`tauri 2.12.5`, `tao 0.37.2`, `btleplug 0.13.5`, `enigo 0.6.1`, `rfd 0.17.2`, `serialport 4.10.1`)

---

## Verdict: REQUEST CHANGES

Overall implementation quality across all three tracks is very high: the `firmware-receiver/` modular split, FreeRTOS queue decoupling, Hub-side Custom-RGB Soft Lock (`FW-01`), iPadOS `UIWindowScene` external display isolation (`main.mm` pre-registration `setDelegate:` swizzle + `ExternalDisplaySceneDelegate` + `ExternalDisplayManager`), Rust crate upgrades + Carbon keycode main-thread dispatch, `OperatorApp`/`ProjectorApp` lazy split, and 603-key EN/RU `TranslateFn` strictness all compile cleanly with zero TypeScript or Clippy warnings.

Two **Major** cross-tier seam issues (`REV-01` and `REV-02`) were uncovered during cross-tier inspection and should be fixed before QA sign-off; both are surgical 5–10 line changes.

---

## Findings

| # | Severity | File:line | Issue | Recommended fix |
| :- | :--- | :--- | :--- | :--- |
| `REV-01` | **major** | [tauri.conf.json](../../host-app/src-tauri/tauri.conf.json) `:21`, [soundEngine.ts](../../host-app/src/services/soundEngine.ts) `:256` | **CSP `connect-src` blocks custom audio `fetch(dataUri)` (`SEC-01` ↔ `FE-07`):** `soundEngine.ts:256` decodes custom uploaded audio (`SoundPackId.Custom`, stored as `data:audio/...;base64,...` in IndexedDB) via `await fetch(dataUri)`. Under CSP Level 3 in WebKit (`WKWebView` on macOS/iPadOS) and Chromium, `fetch()` is governed by `connect-src`, not `media-src`. Because `tauri.conf.json:21` omits `data:` and `blob:` from `connect-src` (and omits `tauri:` from `script-src`/`style-src`/`connect-src` for WebKit custom-scheme origin matching), WebKit refuses `fetch("data:audio/...")` and silently falls back to synthesized SFX whenever custom audio is played or previewed. | Add `data: blob: tauri:` to `connect-src` (and `tauri:` alongside `'self'` in `script-src` and `style-src`) in `host-app/src-tauri/tauri.conf.json:21`, and/or decode `data:` URIs directly via `atob()` → `Uint8Array` in `host-app/src/services/soundEngine.ts:256`. |
| `REV-02` | **major** | [serial_protocol.cpp](../../firmware-receiver/src/serial_protocol.cpp) `:473-490`, [useButtonBox.ts](../../host-app/src/hooks/useButtonBox.ts) `:286,302,311,370` | **`SET_COLOR` clobbers `standby_*` and flashes NVS on every transient arcade LED step (`FW-08` regression + NVS wear):** `serial_protocol.cpp:474-489` writes `dev.standby_r/g/b = r/g/b` and calls `saveDevice(idx)` (7 NVS writes) on every `SET_COLOR`. However, `WhackMole` (`host-app/src/modes/whackMole/index.ts:133,139,147,210,266,270`), `Elimination` (`host-app/src/modes/elimination/index.ts:128,140,189,256,258`), `FastestFinger` (`host-app/src/modes/fastestFinger/index.ts:111,174`), `ColorMatch` (`host-app/src/modes/colorMatch/index.ts:114`), and `Simon` (`host-app/src/modes/simon/index.ts:104,114,167,191`) all emit `SET_COLOR` multiple times per second for transient round colors (`0,0,0` black, `255,100,0` mole orange, `255,0,0` red, `0,255,0` green). This causes ~5–15 ms NVS flash-write stalls + heavy flash wear during gameplay and overwrites `standby_*` with `(0,0,0)` or `(255,0,0)`, defeating `RESTORE_STANDBY` on mode switch, host disconnect, or hub reboot. | 1. In `firmware-receiver/src/serial_protocol.cpp:473-490`, make `SET_COLOR` update **only live transient fields** (`dev.r`, `dev.g`, `dev.b`, optional `dev.anim_mode`, `if (dev.locked) dev.soft_locked = true;`) without mutating `dev.standby_*` and without calling `saveDevice(idx)`.<br>2. In `host-app/src/hooks/useButtonBox.ts:286,302,311,370` (`handleColorChange`, `selectPalette`, `turnOffAllStandbyColors`), call `serialReceiver.configBoxHex(...)` / `serialReceiver.configAllHex(...)` so intentional operator palette/color edits persist to `standby_*` and NVS via `CONFIG_BOX` / `CONFIG_ALL`. |
| `REV-03` | **minor** | [index.html](../../host-app/index.html) `:8-16`, [main.tsx](../../host-app/src/main.tsx) `:1-10` | **Inline `<script>` in `index.html` violates `script-src 'self'` in `tauri dev`:** While `tauri build` injects SHA-256 script hashes for `dist/index.html`, `tauri dev` serves `http://localhost:1420` without precomputed hashes, so WebKit blocks the inline `?view=projector` `<script>` block with a CSP error (mitigated at runtime only because `ProjectorApp.tsx:39-41` repeats the class/attribute setup in `useEffect`). | Move the `?view=projector` class/attribute check to the top of `host-app/src/main.tsx` before `ReactDOM.createRoot(...)` and remove the inline `<script>` tag from `host-app/index.html`. |
| `REV-04` | **minor** | [useTeamManager.ts](../../host-app/src/hooks/useTeamManager.ts) `:92-103,124-133,705-731`, [jsonValidators.ts](../../host-app/src/lib/jsonValidators.ts) | **`importRostersFromJson` lacks schema validation (`SEC-01` completeness):** Picture sets and Guess the Movie JSON imports use `validateImportedPictureSets` / `validateImportedMoviesPayload`, whereas `importRostersFromJson` checks only `Array.isArray(parsed.templates)` before persisting to `localStorage`. Malformed template objects missing `teams: [...]` or carrying non-hex `color` / non-finite `score` can throw inside `loadRosterTemplate` (`template.teams.map(...)`). | Add `validateImportedRostersPayload(raw: unknown)` in `host-app/src/lib/jsonValidators.ts` (validating `id`, `name`, `/^#[0-9a-fA-F]{6}$/` `color`, finite `score >= 0`, and non-empty `teams` arrays) and invoke it in `useTeamManager.ts`. |
| `REV-05` | **minor** | [useButtonBox.ts](../../host-app/src/hooks/useButtonBox.ts) `:121,290,400,411,420`, [useProjectorSync.ts](../../host-app/src/hooks/useProjectorSync.ts) `:80`, [useTeamManager.ts](../../host-app/src/hooks/useTeamManager.ts) `:45,548`, [keybinding-input.tsx](../../host-app/src/components/ui/input/keybinding-input.tsx) `:30-42` | **Residual `any` annotations (`FE-11`) & layout-dependent non-ASCII key capture in `KeybindingInput` (`GOT-019`):**<br>1. Eight `any` occurrences remain across `useButtonBox.ts`, `useProjectorSync.ts`, and `useTeamManager.ts` (`.agents/rules/code-standards.md` forbids `any`).<br>2. `normalizeKeyToken` in `keybinding-input.tsx:41` returns `e.key.toUpperCase()`. Recording a physical letter key while Russian/Cyrillic layout is active (e.g. `e.code === "KeyA"`, `e.key === "ф"`) saves `"Ф"`, missing `macos_carbon_keycode` (`macros.rs:20-73`) instead of binding physical `"A"`. | Replace `any` with `unknown` (narrowing `data` in `handleStateSync`), and map `/^Key([A-Z])$/` / `/^Digit([0-9])$/` from `e.code` in `normalizeKeyToken` before falling back to `e.key.toUpperCase()`. |
| `REV-06` | **nit** | [ExternalDisplaySceneDelegate.swift](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplaySceneDelegate.swift) `:30,44` | **Redundant guard boolean & `makeKeyAndVisible()` on `NonInteractiveExternalWindow`:** Line 30 `(isExternalRole \|\| isDifferentFromMainScreen) && isDifferentFromMainScreen` simplifies to `isDifferentFromMainScreen`. Line 44 calls `makeKeyAndVisible()` on a window whose `canBecomeKey` is `false`; `externalWindow.isHidden = false` activates visibility directly without entering UIKit's key-window transition path. | Simplify line 30 to `guard isDifferentFromMainScreen` and replace `externalWindow.makeKeyAndVisible()` on line 44 with `externalWindow.isHidden = false`. |
| `REV-07` | **nit** | [TeamManagerModal.tsx](../../host-app/src/components/TeamManager/TeamManagerModal.tsx) `:199,213,236,249` | **Segmented format/scoring buttons override height to `h-7` (`28px`):** The four `Team`/`Solo` and `Raw`/`Grand Prix` toggle buttons inside `TeamManagerModal` pass `h-7`, shrinking below the `>= 44pt` (`min-h-11`) iPadOS touch target guideline (`FE-12`). | Replace `h-7` with `min-h-11` on those four segmented toggle buttons. |

---

## Cross-Tier Seam Verification Matrix

| Seam | Producer | Consumer | Status |
| :--- | :--- | :--- | :--- |
| `set_hotkey` IPC | `useButtonBox.ts:409` `invoke("set_hotkey", { boxId, hotkey })` | `serial.rs:250` `set_hotkey(state, box_id: u8, hotkey: String)` | **PASS** |
| `set_macros_enabled` IPC | `OperatorApp.tsx:75,80` `invoke("set_macros_enabled", { enabled })` | `serial.rs:269` `set_macros_enabled(state, enabled: bool)` (default `false`) | **PASS** |
| `has_external_display` IPC | `sidebar-port-section.tsx:66` `invoke<boolean>("has_external_display")` | `lib.rs:32` → `is_external_screen_connected()` (`ExternalDisplayManager.swift:407`) | **PASS** |
| `open_projector_window` IPC | `sidebar-port-section.tsx:109` `invoke("open_projector_window")` | `lib.rs:44` → `open_ios_projector_view` (`ExternalDisplayManager.swift:395`) / desktop `"projector"` window | **PASS** |
| `save_json_file` IPC | `exportJson.ts:10` `invoke<boolean>("save_json_file", { defaultName, content })` | `lib.rs:77` `save_json_file(default_name, content)` (`false` on iOS → Web Share `File` sheet fallback) | **PASS** |
| `ExternalDisplayEvent.Changed` | `ExternalDisplayManager.swift:254` `CustomEvent('external_display_changed', { detail: { connected, width, height } })` | `sidebar-port-section.tsx:84` `window.addEventListener(ExternalDisplayEvent.Changed, ...)` | **PASS** |
| `KeybindingInput` ↔ `macros.rs` | `keybinding-input.tsx` (`Cmd`, `Ctrl`, `Alt`, `Shift`, `SPACE`, `ARROW*`, `ENTER`, `ESCAPE`, `TAB`, `BACKSPACE`, `DELETE`, `Shift++`) | `macros.rs:94-203` (`parse_modifier`, `parse_key_token`, `parse_macro_combo` handling trailing `+`, `macos_carbon_keycode`) | **PASS** *(see `REV-05` for Russian layout `e.code` enhancement)* |
| `tauri.conf.json` CSP ↔ Assets | `index.html` (no external Google Fonts), `index.css` (system font stack), React inline styles (`style-src 'unsafe-inline'`), iOS `file://.../dist/index.html?view=projector` (`base: "./"` + `allowFileAccessFromFileURLs`) | `soundEngine.ts:256` `fetch(dataUri)` & `index.html:8-16` inline `<script>` | **NEEDS FIX (`REV-01`, `REV-03`)** |
| Hub `standby_*` ↔ Host colors | `serial_protocol.cpp` (`CONFIG_BOX` vs `SET_COLOR` vs `RESTORE_STANDBY`) | `useButtonBox.ts` + arcade mode hooks (`whackMole`, `elimination`, `fastestFinger`, `colorMatch`, `simon`) | **NEEDS FIX (`REV-02`)** |

---

## Doc / DoD Checklist

- [x] **`firmware-button-box/` zero modifications:** Verified via `git status --short` and `git diff --stat firmware-button-box/` (`0` changed files).
- [x] **Workstream A — iPadOS `UIWindowScene` External Display Isolation:**
  - `project.yml` and `quest-hub_iOS/Info.plist` match (`UIApplicationSupportsMultipleScenes = true`, `TaoSceneDelegate` for `UIWindowSceneSessionRoleApplication`, `ExternalDisplaySceneDelegate` for `UIWindowSceneSessionRoleExternalDisplayNonInteractive`, `NSBluetooth*UsageDescription`, `SwiftUI.framework`).
  - `main.mm` swizzles `-[UIApplication setDelegate:]` *before* calling original `setDelegate:` so UIKit's selector cache sees `application:configurationForConnectingSceneSession:options:` immediately, routing external roles to `ExternalDisplaySceneDelegate` and leaving `.windowApplication` untouched for `tao 0.37.2`.
  - `ExternalDisplaySceneDelegate` rejects main-screen scenes (`isNonMainScreen`), sets `overscanCompensation = .none`, and hosts `ExternalDisplayView` edge-to-edge (`.ignoresSafeArea()`). Modal main-screen projector fallback removed (`0` main-screen overlays).
  - `ExternalDisplayManager` uses `WeakScriptMessageHandler`, retries main-WebView bridge attachment on cold launch with HDMI/AirPlay already plugged in, and dispatches C-FFI entrypoints synchronously on the main thread when called from Tauri IPC worker threads.
- [x] **Firmware Receiver Remediation (`FW-01..FW-05`, `FW-07`):**
  - Split into focused modules all `< 600` lines (`serial_protocol.cpp` 599, `device_registry.cpp` 568, `espnow_transport.cpp` 219, `ble_nus.cpp` 204, `main.cpp` 55).
  - `FW-01` Hub-side Custom-RGB Soft Lock (`soft_locked` + 30 ms `CMD_LOCK`→`CMD_UNLOCK` press quench + 350 ms rejection flash) preserves custom RGB on locked boxes without touching `firmware-button-box/`.
  - `FW-02` `1..10` box ID validation + `INVALID_BOX_ID = 0xFF` sentinel + legacy `act_0` NVS purge.
  - `FW-03` FreeRTOS `espNowRxQueue`, `bleRxQueue`, `bleTxQueue` drained on `loop()`, 4 ms non-blocking notify pacing, `delay(10)` removed.
  - `FW-04` inactive slot reuse + 7-key NVS cleanup + `esp_now_del_peer` on unregister/MAC change/reset.
  - `FW-05` `BLEDevice::setMTU(247)` + 128-byte overflow-safe `\n` framing on BLE RX and USB Serial RX + MTU-aware TX chunking.
- [ ] **`FW-08` Standby vs Live Color Separation:** Implemented for `STAGE_READY`, `STAGE_GO`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`, `PAUSE_ALL`, `PROBE`, and `RESTORE_STANDBY`, but `SET_COLOR` (`serial_protocol.cpp:474-489`) still overwrites `standby_*` and calls `saveDevice(idx)` (`REV-02`).
- [x] **Native Rust Remediation (`NAT-01..NAT-08`) & Crate Upgrades:**
  - Upgraded `tauri 2.12.5`, `tao 0.37.2`, `btleplug 0.13.5`, `enigo 0.6.1`, `rfd 0.17.2`, `serialport 4.10.1`.
  - `set_hotkey` and `set_macros_enabled` (`AtomicBool` default `false`) registered on both desktop and iOS builders.
  - Async `connect_serial_port` with per-session `stop_flag` (`SerialSession`) and zero mutexes held across `.await`.
  - `ble.rs` awaits `notifications()`, `subscribe()`, `disconnect()`, aborts notification task before disconnect (`GOT-004`), and chunks writes to 180 bytes.
  - `macros.rs` dispatches onto macOS main thread (`run_on_main_thread`), maps ASCII keys to raw Carbon virtual keycodes (`Key::Other(u32)`, `GOT-003` / `ADR-013`), and unconditionally releases modifiers in reverse order.
  - `lib.rs` restricts hide-to-tray to `window.label() == "main"` and exits cleanly via `app.exit(0)`.
- [ ] **Security & CSP (`SEC-01`):** `jsonValidators.ts` validates image URLs (`data:image/...` + `https://`) and movie/picture JSON payloads; `tauri.conf.json` defines explicit CSP, but `connect-src` needs `data: blob:` for `soundEngine.ts` custom audio `fetch(dataUri)` (`REV-01`), `index.html` has an inline script (`REV-03`), and `importRostersFromJson` needs schema validation (`REV-04`).
- [x] **Frontend Remediation (`FE-01..FE-19`, `GOT-009`, `GOT-019`, `GOT-020`):**
  - `App.tsx` lazy-splits `ProjectorApp` (`68.71 kB` chunk) and `OperatorApp` (`418.13 kB` chunk); single-zoom `projectorZoom * 100%` fix (`FE-02`).
  - `savePictureSets` wired with hydration guard + slim `GuessPictureSyncState` (`stageStartedAt`/`pausedElapsedMs`, zero base64 catalog churn, `FE-01`, `FE-14`).
  - Pure `setState` updaters across all mode hooks (`FE-03`), `quizHardwareSync.ts` + lockout preservation (`FE-05`), `SoundEffectType.RoundStart` (`FE-06`), `soundEngine.ts` + `GeneralSettingsModal.tsx` modular splits (`FE-07`, `FE-09`).
  - `603` EN / `603` RU keys with `0` missing and `0` duplicate keys (`FE-10`), `onProbe` visible whenever `isConnected || isTestMode` (`GOT-009`), and `finalizeStageRankings` exposed in `TeamTurnBanner` & `StageLeaderboardModal` (`GOT-020`).
  - Code module line-count ceiling (`<= 800` lines) respected across all code files.

---

## Verification Run

- `git status --short && git diff --stat firmware-button-box/` → **PASS** (`0` modifications in `firmware-button-box/`).
- `cd host-app && npm run build` (`tsc && vite build`) → **PASS** (`0` TypeScript errors, `0` Vite chunk warnings; `ProjectorApp` `68.71 kB`, `OperatorApp` `418.13 kB`, `index` `222.48 kB`).
- `cd host-app/src-tauri && cargo check --all-targets` → **PASS** (`0` errors, `0` warnings).
- `cd host-app/src-tauri && cargo clippy --all-targets -- -D warnings` → **PASS** (`0` warnings).
- `cd host-app/src-tauri && cargo check --target aarch64-apple-ios` → **PASS** (`0` errors, `0` warnings).
- `node` EN↔RU `useI18n.ts` key parity check → **PASS** (`enCount: 603`, `ruCount: 603`, `missingInRu: []`, `missingInEn: []`, `dupEn: []`, `dupRu: []`).
- `./scripts/check-memory-bank.sh` → **3 stale file citations** in `docs/memory-bank/features/xx-design-system.md` referencing deleted `host-app/src/App.css` (`0` absolute-path violations across all `.md` files). Must be updated by `memory-bank-curator` at Step 7 (Remember).
- `pio run` (`firmware-receiver/`) → Not executed in sandboxed subagent session (`~/.platformio` lockfile restriction); static cross-module header/symbol audit completed across all 11 files in `firmware-receiver/{include,src}/` — `qa-analyst` should run `pio run` if unsandboxed toolchain access is available.

---

## Architectural Notes & Suggested Tech-Debt Entries

- **TD candidate (`FW-01` Hardware-Level Custom-Color Lock Opcode):** `firmware-button-box/src/main.cpp` still enforces solid red `(255,0,0)` on `cmd == 2` (`CMD_LOCK`). While `firmware-receiver/` now mitigates this via Hub-side Custom-RGB Soft Lock (`soft_locked` + 30 ms press quench + 350 ms rejection flash), a future `firmware-button-box/` flash cycle should add native custom-RGB lock rendering on the box so zero RF round-trip is needed when a soft-locked box is pressed.
- **TD candidate (`FW-06` Receiver Power-Save Documentation):** Confirm `docs/en/03_serial_protocol.md` and `docs/en/06_troubleshooting.md` explicitly note that ESP-NOW + NimBLE coexistence keeps the ESP32 receiver hub radio active (`esp_wifi_set_ps(WIFI_PS_MIN_MODEM)` max) and that deep sleep applies exclusively to battery-powered `firmware-button-box/` nodes.

---

## Memory Notes

- **New/changed terms:**
  - `ExternalDisplaySceneDelegate` / `ExternalDisplayView` / `NonInteractiveExternalWindow` (`host-app/src-tauri/gen/apple/Sources/quest-hub/`) — iPadOS `UIWindowSceneSessionRoleExternalDisplayNonInteractive` scene-isolated spectator window architecture replacing the legacy `UIScreen.screens` window/modal approach.
  - `soft_locked` (`RegisteredDevice::soft_locked` in `firmware-receiver/include/main.h`) — Hub-side Custom-RGB Soft Lock state allowing locked boxes to display custom RGB (`STAGE_READY`, `SOLO_ACTIVE`, `PAUSE_ALL`, `PROBE`) while quenching physical presses on `firmware-button-box/` without reflashing box firmware.
  - `set_macros_enabled` (`host-app/src-tauri/src/serial.rs`) — Tauri IPC boolean gate (`AtomicBool`, default `false`) restricting OS keystroke injection strictly to unpaused Simple mode when not buzz-assigning.
  - `GuessPictureSyncState` (`host-app/src/modes/types.ts`) — slim projector sync contract transmitting only the active picture item and `stageStartedAt`/`pausedElapsedMs` anchors instead of full base64 `PictureSet[]` catalogs.
- **Decisions:**
  - iPadOS external display uses ObjC runtime swizzling of `-[UIApplication setDelegate:]` in `main.mm` *prior* to invoking the original `setDelegate:` so UIKit's selector cache sees `application:configurationForConnectingSceneSession:options:` on `tao`'s `AppDelegate`, routing external display scenes to `ExternalDisplaySceneDelegate` while keeping `.windowApplication` on `TaoSceneDelegate`.
- **Gotchas:**
  - **CSP `connect-src` vs `fetch(dataUri)`:** Decoding `data:audio/...` or `blob:` URLs via `fetch()` in `WKWebView` requires `data: blob:` in `connect-src` (`media-src` only covers `<audio>`/`<video>` elements), or direct `atob()` decoding in JS.
  - **`SET_COLOR` vs `CONFIG_BOX` NVS & Standby Semantics:** Game modes emit `SET_COLOR` at multi-Hz rates for transient round colors; `SET_COLOR` on `firmware-receiver` must never overwrite `standby_*` or write NVS (`saveDevice`), whereas operator palette/color edits must use `CONFIG_BOX` / `CONFIG_ALL`.
- **Code map changes:**
  - `firmware-receiver/src/main.cpp` split into `firmware-receiver/include/main.h` and `firmware-receiver/src/{main,device_registry,espnow_transport,ble_nus,serial_protocol}.{h,cpp}`.
  - `host-app/src/App.tsx` split into lazy-loaded `host-app/src/components/App/{OperatorApp,ProjectorApp}.tsx`; `host-app/src/App.css` deleted.
  - `host-app/src/services/soundEngine.ts` split synth presets into `host-app/src/services/sound/{synthUtils.ts,packs/{tvQuiz,classicArcade,minimalDigital,cartoonFun}.ts}`.
  - `host-app/src/components/Settings/GeneralSettingsModal.tsx` split tabs into `host-app/src/components/Settings/tabs/{ProjectorTab,LightingTab,AudioTab}.tsx`.
  - Added `host-app/src/lib/{exportJson,jsonValidators,quizHardwareSync}.ts` and `host-app/src/modes/guessPicture/{defaults,usePictureCatalogActions}.ts`.
  - Added `host-app/src-tauri/gen/apple/Sources/quest-hub/{ExternalDisplaySceneDelegate,ExternalDisplayView}.swift`.
- **Stale memory:**
  - `docs/memory-bank/features/xx-design-system.md` (3 occurrences) still cites deleted `host-app/src/App.css` (flagged by `./scripts/check-memory-bank.sh`).
  - `docs/memory-bank/features/07-projector-display.md` and `docs/memory-bank/gotchas.md` (`GOT-005`) describe the superseded `UIScreen.screens` + `UIWindow` external display manager and single-bundle `App.tsx`, and should be updated to reflect the `UIWindowScene` + `ExternalDisplaySceneDelegate` + `ProjectorApp` lazy split.
