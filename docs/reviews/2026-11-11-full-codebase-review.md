# Code Review: Full-Codebase Architecture & Code Audit

- **Date:** 2026-11-11
- **Scope:** Full 3-tier codebase audit — Tier 1 Firmware ([firmware-receiver/](../../firmware-receiver), [firmware-button-box/](../../firmware-button-box)), Tier 2 Native Rust & iOS Swift ([host-app/src-tauri/](../../host-app/src-tauri)), Tier 3 Frontend React 19 + TypeScript ([host-app/src/](../../host-app/src)), and Cross-Tier Protocol & Documentation Parity ([docs/en/](../../docs/en))
- **Working Tree Note:** Audited against the live working tree on disk, including uncommitted modifications in [ExternalDisplayManager.swift](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift), [App.tsx](../../host-app/src/App.tsx), [ProjectorView.tsx](../../host-app/src/components/ProjectorView.tsx), [GeneralSettingsModal.tsx](../../host-app/src/components/Settings/GeneralSettingsModal.tsx), [sidebar-port-section.tsx](../../host-app/src/components/Sidebar/sidebar-port-section.tsx), [useI18n.ts](../../host-app/src/hooks/useI18n.ts), [index.css](../../host-app/src/index.css), and [enums.ts](../../host-app/src/types/enums.ts). Findings involving uncommitted changes are explicitly marked **`[Uncommitted]`**.
- **Verdict:** **REQUEST CHANGES**

---

## Executive Summary

Quest Hub demonstrates a cohesive 3-tier architecture, clean visual polish, zero TypeScript/Rust compiler errors (`npm run build` and `cargo check --all-targets` pass cleanly), and 100% EN↔RU key parity (`552` keys each) inside [useI18n.ts](../../host-app/src/hooks/useI18n.ts).

However, the audit uncovered **5 Blocker**, **15 Major**, **14 Minor**, and **6 Nit** findings across the three tiers that break core hardware lighting/pairing semantics, OS macro isolation, data persistence, and spectator display scaling:

| Severity | Tier 1: Firmware | Tier 2: Rust & Swift | Tier 3: React & TS | Tier 4: Cross-Tier / Sec | **Total** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Blocker** | 2 | 1 | 2 | 0 | **5** |
| **Major** | 4 | 3 | 6 | 2 | **15** |
| **Minor** | 2 | 3 | 8 | 1 | **14** |
| **Nit** | 2 | 1 | 3 | 0 | **6** |
| **Total** | **10** | **8** | **19** | **3** | **40** |

### Top 5 Blockers Requiring Immediate Resolution
1. **FW-01 (Blocker):** Hardware `LOCK` (`command = 2`) ignores RGB/animation payloads on the Button Box and forces solid bright RED `(255,0,0)` — causing `PROBE`, `SOLO_ACTIVE` (Whack-a-Mole / Simon), `PAUSE_ALL`, and `HIGHLIGHT_WINNER` to light inactive boxes solid red instead of turning them off (`0,0,0`) or dimming them.
2. **FW-02 (Blocker):** Off-by-zero device pairing in `registerDevice()` assigns `box_id = 0` to the very first factory-fresh Button Box paired to an empty Receiver Hub; the Button Box ignores `assigned_id == 0` while the Hub persists `BOX_ID:0`.
3. **NAT-01 (Blocker):** Frontend `setHotkey` invokes non-existent Tauri command `"set_hotkey"` (Rust registers `"update_hotkey_map"`), AND Rust's `handle_serial_line` injects Enigo OS keystrokes (`'0'`..`'9'`) on every physical button press across **all 11 game modes** without mode gating.
4. **FE-01 (Blocker):** `GuessPicture` never calls `savePictureSets()` anywhere outside initial seed/migration in [pictureStorage.ts](../../host-app/src/services/pictureStorage.ts#L72-L81), AND a duplicate `useEffect` in [guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L226-L236) immediately overwrites `rebuildActiveItems()`. All custom photo uploads, categories, zoom points, and JSON imports vanish on reload.
5. **FE-02 (Blocker — `[Uncommitted]`):** Uncommitted projector zoom changes apply **both** root `html` `font-size: ${projectorZoom * 100}%` AND CSS `transform: scale(var(--projector-scale))` simultaneously, compounding default `2.0x` zoom into **`4.0x` (400%)** and overflowing the spectator canvas.

---

## Tier 1 — Firmware Findings (`firmware-receiver/` & `firmware-button-box/`)

### Blockers

#### FW-01 · `[blocker]` Hardware `LOCK` (`cmd=2`) discards RGB/animation payloads and forces solid RED `(255,0,0)` across `PROBE`, `SOLO_ACTIVE`, `PAUSE_ALL`, and `HIGHLIGHT_WINNER`
- **Locations:**
  - [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L978-L989) (`sendConfigToBox`)
  - [firmware-button-box/src/main.cpp](../../firmware-button-box/src/main.cpp#L261-L275) (`onDataRecv`), [L308-L311](../../firmware-button-box/src/main.cpp#L308-L311), [L420-L423](../../firmware-button-box/src/main.cpp#L420-L423) (`updateAnimations`)
- **Problem:**
  1. On the Receiver Hub, [`sendConfigToBox`](../../firmware-receiver/src/main.cpp#L978-L989) **only** ever transmits `packet.command = registry[index].locked ? 2 : 3`. Opcodes `1` (`SET_COLOR`) and `4` (`CONFIRM_SUCCESS`) are never transmitted by the Hub (and `command == 5` checked at [firmware-button-box/src/main.cpp:261](../../firmware-button-box/src/main.cpp#L261) is undocumented/dead).
  2. On the Button Box, [`onDataRecv`](../../firmware-button-box/src/main.cpp#L261) checks `if (packet.command == 1 || packet.command == 3 || packet.command == 4 || packet.command == 5)` — explicitly **excluding `packet.command == 2` (`LOCK`)** from updating `ledR`, `ledG`, `ledB`, and `animMode`!
  3. Worse, `packet.command == 2` transitions `currentLedState = STATE_LOCKED` ([L272-L274](../../firmware-button-box/src/main.cpp#L272-L274)), which renders `fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0))` for 300 ms and then falls back to `STATE_IDLE` where `if (isLocked) { fill_solid(leds, NUM_LEDS, CRGB(255, 0, 0)); }` ([L309-L311](../../firmware-button-box/src/main.cpp#L309-L311)).
  4. Consequently, every composite Hub command that locks non-participating boxes while assigning custom RGB/OFF states — [`PROBE`](../../firmware-receiver/src/main.cpp#L661-L671) (`0,0,0` off), [`SOLO_ACTIVE`](../../firmware-receiver/src/main.cpp#L753-L765) (`0,0,0` off in Whack-a-Mole & Simon), [`PAUSE_ALL`](../../firmware-receiver/src/main.cpp#L569-L578) (`60,45,10` dim amber), [`HIGHLIGHT_WINNER`](../../firmware-receiver/src/main.cpp#L724-L740) (dimmed `r/5,g/5,b/5`), and `SET_COLOR` on a locked box — **lights every locked box solid bright RED `(255, 0, 0)`** instead!
- **Fix:**
  - Accept RGB and `anim_mode` updates on `packet.command == 2` as well (`if (packet.command >= 1 && packet.command <= 4)`).
  - In `STATE_IDLE` when `isLocked == true`, render `(ledR, ledG, ledB)` using `animMode` (allowing `(0, 0, 0)` black/off, `(60, 45, 10)` dim amber pause, or `(255, 0, 0)` explicit red lock when requested by the Hub), and reserve `STATE_LOCKED` red flash strictly for local button-press rejection when `isLocked` is true ([L190-L193](../../firmware-button-box/src/main.cpp#L190-L193)).

#### FW-02 · `[blocker]` Off-by-zero ID assignment in `registerDevice()` assigns `box_id = 0` to the first paired Button Box
- **Locations:**
  - [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L901-L932) (`registerDevice`), [L343-L345](../../firmware-receiver/src/main.cpp#L343-L345) (`onDataRecv`)
  - [firmware-button-box/src/main.cpp](../../firmware-button-box/src/main.cpp#L14) (`boxId = 0`), [L297](../../firmware-button-box/src/main.cpp#L297) (`if (packet.assigned_id != 0 && packet.assigned_id != boxId)`)
- **Problem:**
  - A factory-fresh Button Box boots with `boxId = 0` (`preferences.getUChar("box_id", 0)` at [firmware-button-box/src/main.cpp:63](../../firmware-button-box/src/main.cpp#L63)).
  - When it transmits its first packet (`packet.box_id = 0`) to a freshly reset Receiver Hub, [`registerDevice(mac, 0)`](../../firmware-receiver/src/main.cpp#L912-L913) checks `if (findDeviceIndex(assigned_id) != -1)` — which evaluates to `-1 != -1` (`false`)! Thus `assigned_id` remains **`0`** instead of advancing into the `1..10` loop ([L914-L919](../../firmware-receiver/src/main.cpp#L914-L919)).
  - The Hub saves `BOX_ID:0` into NVS and replies with `assigned_id = 0`, which the Button Box **ignores** (`packet.assigned_id != 0` at [firmware-button-box/src/main.cpp:297](../../firmware-button-box/src/main.cpp#L297)), leaving the box permanently unconfigured while violating the `1..10` ID contract in [03_serial_protocol.md](../../docs/en/03_serial_protocol.md#L49).
  - Additionally, when the registry is full (`deviceCount >= MAX_DEVICES`), `registerDevice` returns `0` ([L931](../../firmware-receiver/src/main.cpp#L931)), and `onDataRecv` ([L344](../../firmware-receiver/src/main.cpp#L344)) calls `findDeviceIndex(0)`, colliding with `box_id == 0`.
- **Fix:**
  - Change [firmware-receiver/src/main.cpp:913](../../firmware-receiver/src/main.cpp#L913) to `if (assigned_id < 1 || assigned_id > MAX_DEVICES || findDeviceIndex(assigned_id) != -1)` and return `0xFF` on full-registry failure, guarding `onDataRecv` before indexing `registry[]`.

---

### Majors

#### FW-03 · `[major]` Unsynchronized multi-core RTOS state + blocking `delay(10)` & NVS flash writes inside ESP-NOW / BLE callbacks
- **Locations:**
  - [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L27-L35) (`broadcastOutput`), [L62-L81](../../firmware-receiver/src/main.cpp#L62-L81) (`MyRxCallbacks::onWrite`), [L329-L369](../../firmware-receiver/src/main.cpp#L329-L369) (`onDataRecv`)
- **Problem:**
  - `onDataRecv` runs on the high-priority Wi-Fi task (Core 0), `MyRxCallbacks::onWrite` runs on the BLE BTC task, and `loop()`/`handleSerialInput()` runs on the Arduino `loopTask` (Core 1). All three concurrently read and mutate `registry[]`, `deviceCount`, `backupStates[]`, `isPaused`, `isProbing`, `preferences` (NVS), and `pTxCharacteristic` with **zero synchronization** (violating [checklist.md](../../.agents/agents/architect-reviewer/checklist.md) #1).
  - Inside `onDataRecv`, [`broadcastOutput`](../../firmware-receiver/src/main.cpp#L33) executes blocking `delay(10)` per emitted line when BLE is connected (up to 30–40 ms per packet on registration + NVS flash erase/write in `saveDevice()`), stalling the Wi-Fi task, inflating buzzer latency well past `< 5 ms`, and risking simultaneous-buzz packet drops or task watchdog resets.
- **Fix:**
  - Push received ESP-NOW packets (`mac + ButtonPacket`) and incoming BLE RX chunks into lock-free FreeRTOS queues (`xQueueSend`), and process all `registry[]` mutations, NVS writes, ESP-NOW replies, and BLE notifications exclusively on the `loop()` task (with non-blocking ring-buffered BLE TX pacing instead of `delay(10)`).

#### FW-04 · `[major]` Permanent registry slot exhaustion on `UNREGISTER` & ESP-NOW 20-peer hardware table leak
- **Locations:**
  - [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L837-L858) (`UNREGISTER`), [L873-L884](../../firmware-receiver/src/main.cpp#L873-L884) (`RESET_ALL`), [L902-L928](../../firmware-receiver/src/main.cpp#L902-L928) (`registerDevice`), [L969-L976](../../firmware-receiver/src/main.cpp#L969-L976) (`ensurePeerAdded`)
- **Problem:**
  - `UNREGISTER:<id>` sets `registry[idx].active = false` without decrementing/compacting `registry[]` or reusing inactive slots in `registerDevice()` (`if (deviceCount < MAX_DEVICES)` at [L921](../../firmware-receiver/src/main.cpp#L921) only appends at `registry[deviceCount++]`). After 10 unregister/re-pair cycles across a venue's lifetime, `deviceCount` hits `MAX_DEVICES (10)` and **no new Button Boxes can ever register** until `RESET_ALL`.
  - `UNREGISTER` also leaves orphan NVS keys (`r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`).
  - `esp_now_del_peer()` is **never called** on `UNREGISTER`, MAC reassignment ([L905](../../firmware-receiver/src/main.cpp#L905)), or `RESET_ALL` ([L873](../../firmware-receiver/src/main.cpp#L873)); after 20 peer additions, ESP-IDF's hardware ESP-NOW peer table fills and `esp_now_add_peer()` fails permanently until reboot.
- **Fix:**
  - Reuse `registry[i].active == false` slots in `registerDevice()` (or compact the array on `UNREGISTER`), remove per-ID NVS keys on `UNREGISTER`, and call `esp_now_del_peer(old_mac)` on `UNREGISTER`, MAC replacement, and `RESET_ALL`.

#### FW-05 · `[major]` BLE NUS RX chunk fragmentation corrupts commands > 20 bytes
- **Locations:**
  - [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L62-L81) (`MyRxCallbacks::onWrite`), [L290](../../firmware-receiver/src/main.cpp#L290) (`BLEDevice::init`), [L371-L386](../../firmware-receiver/src/main.cpp#L371-L386) (`handleSerialInput`)
- **Problem:**
  - `MyRxCallbacks::onWrite` declares a **local** `String inputBuffer = ""` per GATT write and, at [L77-L79](../../firmware-receiver/src/main.cpp#L77-L79), executes `processSerialCommand(inputBuffer)` even when no `\n` terminator has arrived!
  - Whenever BLE MTU defaults to 23 bytes (20-byte ATT payload — note `BLEDevice::setMTU(247)` is never called at [L290](../../firmware-receiver/src/main.cpp#L290)) or a client chunks writes (as documented in [01_architecture.md](../../docs/en/01_architecture.md#L166)), any command longer than 20 bytes (e.g., `CONFIG_BOX:10:255,255,255:BREATHING\n` = 36 bytes, `HIGHLIGHT_WINNER:1:0,255,100\n` = 29 bytes) is split into two partial strings and **both fail as `UNKNOWN_COMMAND`**.
  - Neither BLE RX nor `serialBuffer` ([L383](../../firmware-receiver/src/main.cpp#L383)) enforces a maximum line length cap (heap exhaustion vector on malformed newline-free streams).
- **Fix:**
  - Persist a bounded fixed-size `char bleRxBuf[128]` across `onWrite` calls, dispatch commands **only** on `\n` (matching `handleSerialInput`), cap both buffers at 128 bytes, and call `BLEDevice::setMTU(247)` during BLE initialization.

#### FW-06 · `[major]` 500 ms unconditional boot `delay(500)` penalizes deep-sleep button wake-ups + unguarded callback globals & USB CDC blocking
- **Locations:**
  - [firmware-button-box/src/main.cpp](../../firmware-button-box/src/main.cpp#L24-L30), [L39](../../firmware-button-box/src/main.cpp#L39), [L141](../../firmware-button-box/src/main.cpp#L141), [L215-L303](../../firmware-button-box/src/main.cpp#L215-L303)
  - [firmware-button-box/platformio.ini](../../firmware-button-box/platformio.ini#L12) (`-DARDUINO_USB_CDC_ON_BOOT=1`)
- **Problem:**
  - [`setup()`](../../firmware-button-box/src/main.cpp#L39) calls `delay(500)` **before** checking `esp_sleep_get_wakeup_cause()` ([L42](../../firmware-button-box/src/main.cpp#L42)), adding half a second of dead latency when a player wakes a sleeping button box by pressing it, plus another `delay(30)` inside `sendEvent` ([L141](../../firmware-button-box/src/main.cpp#L141)).
  - Globals mutated inside Wi-Fi task callbacks (`onDataSent` / `onDataRecv`) and read in `loop()` (`currentLedState`, `stateTimer`, `isLocked`, `ledR/G/B`, `animMode`, `boxId`, `expectingResponse`, `failedPingCount`, `connectionEstablished`) are not `volatile` or atomic.
  - Calling `Serial.printf` inside `onDataSent`/`onDataRecv` on ESP32-C3 with `ARDUINO_USB_CDC_ON_BOOT=1` can stall the Wi-Fi callback if USB VBUS is powered via a wall charger/powerbank with no host reading CDC TX FIFOs.
- **Fix:**
  - Skip `delay(500)` when `esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_GPIO`, replace `delay(30)` in `sendEvent` with non-blocking state machine timing, mark cross-context state atomic/`volatile` (or queue packets to `loop()`), and guard/remove `Serial.printf` inside ESP-NOW callbacks.

---

### Minors & Nits

#### FW-07 · `[minor]` `firmware-receiver/src/main.cpp` exceeds 800-line modular ceiling (990 lines)
- **Location:** [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L1-L990)
- **Problem:** At 990 lines, `main.cpp` exceeds the 800-line hard limit in [modular-architecture-and-file-size.md](../../.agents/rules/modular-architecture-and-file-size.md#L15).
- **Fix:** Split into focused translation units under `firmware-receiver/src/`: `main.cpp`, `espnow_transport.{h,cpp}`, `ble_nus.{h,cpp}`, `serial_protocol.{h,cpp}`, and `device_registry.{h,cpp}`.

#### FW-08 · `[minor]` `LOCK`, `UNLOCK`, and `SET_ANIM` overwrite persistent NVS standby colors during temporary lighting overrides
- **Locations:** [firmware-receiver/src/main.cpp](../../firmware-receiver/src/main.cpp#L510-L535) (`SET_ANIM`), [L689-L721](../../firmware-receiver/src/main.cpp#L689-L721) (`LOCK`/`UNLOCK`)
- **Problem:** Composite commands (`STAGE_GO`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`, `PROBE`) mutate `registry[i].r/g/b` in RAM without saving to NVS so `RESTORE_STANDBY` can reload NVS colors. However, any subsequent `LOCK:<id>` / `UNLOCK:<id>` / `SET_ANIM:<id>` calls `saveDevice(idx)`, persisting the temporary override color (e.g. `0,0,0` black or `0,255,0` green) into NVS and corrupting `RESTORE_STANDBY`!
- **Fix:** Separate `standby_r/g/b/anim` (persisted in NVS) from `live_r/g/b/anim` (transient stage override) on `RegisteredDevice`.

#### FW-09 · `[nit]` Dead `connectionEstablished` variable & unimplemented connection-loss LED warning
- **Locations:** [firmware-button-box/src/main.cpp](../../firmware-button-box/src/main.cpp#L28), [L223-L227](../../firmware-button-box/src/main.cpp#L223-L227), [L255](../../firmware-button-box/src/main.cpp#L255); [firmware-button-box/include/main.h](../../firmware-button-box/include/main.h#L12)
- **Problem:** `connectionEstablished` is written in `onDataSent`/`onDataRecv` (`failedPingCount >= 3` sets `connectionEstablished = false`), but is **never read anywhere** in `main.cpp`. Unused `BOX_HARDWARE_ID` macro in `main.h:12` is also dead.
- **Fix:** Either render the warning pulse promised in [03_serial_protocol.md:206](../../docs/en/03_serial_protocol.md#L206) when `!connectionEstablished` or remove the dead variable and update docs; remove `BOX_HARDWARE_ID`.

#### FW-10 · `[nit]` Stale GPIO comment in `goToSleep()` (`GPIO 9` vs `GPIO 3`)
- **Location:** [firmware-button-box/src/main.cpp](../../firmware-button-box/src/main.cpp#L444)
- **Problem:** Comment states `Configure GPIO 9 wakeup` while `BUTTON_PIN` is `3` (`1ULL << BUTTON_PIN`).
- **Fix:** Update comment to `GPIO 3 (BUTTON_PIN)`.

---

## Tier 2 — Native Rust & iOS Swift Findings (`host-app/src-tauri/`)

### Blocker

#### NAT-01 · `[blocker]` Broken `set_hotkey` IPC command name + Ungated Enigo OS keystroke injection across ALL 11 game modes
- **Locations:**
  - [host-app/src/hooks/useButtonBox.ts](../../host-app/src/hooks/useButtonBox.ts#L389) (`invoke("set_hotkey", { boxId, hotkey })`)
  - [host-app/src-tauri/src/serial.rs](../../host-app/src-tauri/src/serial.rs#L174-L183) (`update_hotkey_map`), [L198-L240](../../host-app/src-tauri/src/serial.rs#L198-L240) (`handle_serial_line`)
  - [host-app/src-tauri/src/lib.rs](../../host-app/src-tauri/src/lib.rs#L138), [L167](../../host-app/src-tauri/src/lib.rs#L167)
- **Problem:**
  1. **IPC Name Mismatch:** [`useButtonBox.ts:389`](../../host-app/src/hooks/useButtonBox.ts#L389) calls `invoke("set_hotkey", { boxId, hotkey })`, whereas Rust registers `update_hotkey_map(state, map: HashMap<u8, String>)`! Every attempt by the user to record/save a custom macro hotkey in the UI throws a Tauri command-not-found error (`Failed to set hotkey for box ...`).
  2. **Ungated OS Keystroke Injection:** In [`handle_serial_line`](../../host-app/src-tauri/src/serial.rs#L198-L240) (called for both USB Serial and BLE NUS!), Rust unconditionally executes `macros::trigger_macro` on **every** `BOX_ID:<id>:PRESSED` event regardless of active game mode, and defaults unmapped boxes `0..=9` to typing `'0'`..`'9'` ([L206-L209](../../host-app/src-tauri/src/serial.rs#L206-L209))! During `FirstWin`, `WhackMole`, `GuessMovie`, etc., players buzzing in physically type digits into focused text inputs in Quest Hub or into external macOS apps — violating [checklist.md](../../.agents/agents/architect-reviewer/checklist.md) #7 and [02_gameplay_mechanics.md](../../docs/en/02_gameplay_mechanics.md#L48-L62).
- **Fix:**
  - Add an atomic/mutex `macros_enabled: AtomicBool` (default `false`, enabled **only** when `GameMode.Simple` is active via a `set_macros_enabled(enabled: bool)` command) in `SerialState`.
  - Align the hotkey command signature (`set_hotkey(box_id: u8, hotkey: String)` or pass the full `HashMap<u8, String>` to `update_hotkey_map`) and remove the implicit `'0'..'9'` fallback when no hotkey is configured or macros are disabled.

---

### Majors

#### NAT-02 · `[major]` `[Uncommitted]` UIKit Main-Thread violation, hot-plug bridge omission, and `UIButton.Configuration` override in `ExternalDisplayManager.swift`
- **Locations:**
  - [host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L28-L31), [L48-L63](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L48-L63), [L78-L86](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L78-L86), [L111](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L111), [L141](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L141), [L273-L284](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L273-L284)
  - [host-app/src-tauri/src/lib.rs](../../host-app/src-tauri/src/lib.rs#L35-L38) (`has_external_display`)
- **Problem:**
  1. **UIKit Off-Main-Thread Access:** `quest_hub_has_external_display()` ([L28-L30](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L28-L30)) calls `isExternalScreenConnected()` directly **without** `DispatchQueue.main.sync` (unlike `open`/`close`/`sync` at [L12-L26](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L12-L26)), reading `@MainActor`-isolated `UIScreen.screens`, `UIScreen.main`, and `UIApplication.shared.connectedScenes` from Tauri IPC threads (triggering Main Thread Checker assertions / undefined UIKit behavior on iOS).
  2. **Hot-Plug Bridge Omission:** `screenDidConnect` ([L58-L63](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L58-L63)) calls `findAndAttachExternalScene()` **without** calling `attachBridgeToMainWebView()`. If an external HDMI/AirPlay screen connects before `openExternalDisplay()` was ever called, the external `WKWebView` mounts with no `projectorBridge` registered on the main operator `WKWebView`, leaving it permanently stuck on "Waiting for operator...".
  3. **`UIButton.Configuration` Clobbers Styling + Hardcoded String + Small Touch Target:** In [`setupModalProjector()`](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L273-L284), setting `closeButton.configuration = UIButton.Configuration.plain()` at [L283](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L283) *after* `setTitle("✕ Close Projector")`, `setTitleColor`, and `backgroundColor` overrides legacy `UIButton` properties in iOS 15+. Moreover, `"✕ Close Projector"` is hardcoded English, and `contentInsets(top: 10, bottom: 10)` yields ~37 pt height (`< 44×44 pt` minimum in [ipados-hig.md](../../.agents/rules/ipados-hig.md#L14)).
  4. **Deprecated `UIApplication.shared.windows` (`[Uncommitted]`):** Added at [L111](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L111) and [L141](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift#L141) (deprecated since iOS 15; `connectedScenes` already covers scene windows).
- **Fix:**
  - Marshal `quest_hub_has_external_display()` onto `DispatchQueue.main` (`Thread.isMainThread ? ... : DispatchQueue.main.sync { ... }`).
  - Call `attachBridgeToMainWebView()` inside `screenDidConnect` (and bootstrap `ExternalDisplayManager.shared` at app startup in `main.mm` so hot-plug observers are active immediately).
  - Configure title, colors, corner style, and ≥ 44 pt `frame`/`heightAnchor` directly on `UIButton.Configuration.filled()` (or localize via a passed label parameter) and remove deprecated `UIApplication.shared.windows` loops.

#### NAT-03 · `[major]` BLE `connect_ble_device` notification subscription race, reconnect disconnect race, and unchunked GATT writes
- **Locations:** [host-app/src-tauri/src/ble.rs](../../host-app/src-tauri/src/ble.rs#L88-L99), [L147-L215](../../host-app/src-tauri/src/ble.rs#L147-L215), [L240-L254](../../host-app/src-tauri/src/ble.rs#L240-L254)
- **Problem:**
  1. **Session Initialization Order Race:** `connect_ble_device` spawns the notification listener task at [L147](../../host-app/src-tauri/src/ble.rs#L147) *before* storing `*session_guard = Some(BleSession { ... })` at [L207](../../host-app/src-tauri/src/ble.rs#L207). Inside the spawned task ([L175](../../host-app/src-tauri/src/ble.rs#L175)), `if guard.is_none() { break; }` executes on each notification — if an initial notification arrives before `L207` acquires the lock, the listener exits immediately!
  2. **Async `subscribe()` Race:** `peripheral_clone.subscribe(&tx_char_clone).await` ([L149](../../host-app/src-tauri/src/ble.rs#L149)) runs inside `async_runtime::spawn` with `let _ = ...` (swallowing CCCD errors), while `connect_ble_device` immediately returns `Ok` to the frontend, which immediately fires `LIST_DEVICES` ([useSerialConnection.ts:158](../../host-app/src/hooks/useSerialConnection.ts#L158)) before notifications are subscribed — losing the device list response!
  3. **Fire-and-Forget Disconnect Race on Reconnect:** At [L91-L93](../../host-app/src-tauri/src/ble.rs#L91-L93), tearing down a prior `BleSession` spawns `p.disconnect().await` in the background without awaiting it before calling `peripheral.connect().await` ([L126](../../host-app/src-tauri/src/ble.rs#L126)) on the same CoreBluetooth peripheral, causing intermittent reconnect disconnects.
  4. **Mutex `.unwrap()`:** `ble_state.session.lock().unwrap()` at [L99](../../host-app/src-tauri/src/ble.rs#L99) (whereas all other locks in `ble.rs` handle poison errors cleanly).
- **Fix:**
  - `await` `prev.peripheral.disconnect()` directly in `connect_ble_device` before connecting.
  - `await` `peripheral.subscribe(&tx_char)` and `peripheral.notifications()` **before** spawning the reader loop, propagate errors via `?`, store `Some(BleSession)` under the mutex before releasing the reader (or use a per-session `CancellationToken` / `AbortHandle`), and chunk `send_ble_cmd` writes or pair with `BLEDevice::setMTU(247)` + FW-05 framing fix.

#### NAT-04 · `[major]` Serial reader reconnect race, synchronous IPC main-thread blocking (`150 ms`), and 10 `.unwrap()` calls
- **Locations:** [host-app/src-tauri/src/serial.rs](../../host-app/src-tauri/src/serial.rs#L49-L137), [L152-L183](../../host-app/src-tauri/src/serial.rs#L152-L183), [L201](../../host-app/src-tauri/src/serial.rs#L201)
- **Problem:**
  - `connect_serial_port` and `send_serial_cmd` are synchronous `#[tauri::command]` functions (no `async`), executing `std::thread::sleep(Duration::from_millis(150))` ([L60](../../host-app/src-tauri/src/serial.rs#L60)) and serial port syscalls on the Tauri command thread, and locking `state.port.lock().unwrap()` across 10 call sites.
  - The reader `std::thread` checks shared `state.port.lock().unwrap().is_none()` ([L97](../../host-app/src-tauri/src/serial.rs#L97)) and sets `*guard = None` on read error ([L119-L120](../../host-app/src-tauri/src/serial.rs#L119-L120)) instead of owning a per-connection `Arc<AtomicBool>` cancellation flag. If the old reader thread wakes up > 150 ms after a port switch, it sees `Some(new_port)` and either stays alive in parallel or wipes `*guard = None` on the new port!
- **Fix:**
  - Attach a per-session `Arc<AtomicBool>` (`stop_flag`) + connection generation ID to each reader thread so an old reader never touches a new `SerialState::port`, make `connect_serial_port` `async`, and replace `.unwrap()` with `.map_err(|e| e.to_string())?`.

---

### Minors & Nit

#### NAT-05 · `[minor]` Desktop `projector` window close hides instead of unmounting, and Tray Quit calls `std::process::exit(0)`
- **Locations:** [host-app/src-tauri/src/lib.rs](../../host-app/src-tauri/src/lib.rs#L199), [L224-L231](../../host-app/src-tauri/src/lib.rs#L224-L231)
- **Problem:**
  - `on_window_event` intercepts `CloseRequested` on **every** desktop window ([L224-L229](../../host-app/src-tauri/src/lib.rs#L224-L229)), hiding the `projector` window instead of restricting hide-to-tray to `"main"` (or pausing `ProjectorView` subscriptions when hidden).
  - Tray `"quit"` calls `std::process::exit(0)` ([L199](../../host-app/src-tauri/src/lib.rs#L199)) instead of `app.exit(0)`, bypassing Rust destructors, BLE disconnect cleanup, and Enigo modifier key release.
- **Fix:** Apply hide-on-close only when `window.label() == "main"` (or emit visibility state to `projector`), and replace `std::process::exit(0)` with `app.exit(0)`.

#### NAT-06 · `[minor]` `macros.rs` drops modifier keys on multi-modifier combos & recreates `Enigo::new` per button press
- **Location:** [host-app/src-tauri/src/macros.rs](../../host-app/src-tauri/src/macros.rs#L10-L120)
- **Problem:**
  - `Enigo::new(&Settings::default())` is constructed from scratch on every button press ([L17](../../host-app/src-tauri/src/macros.rs#L17)).
  - If releasing a modifier returns an error midway ([L113](../../host-app/src-tauri/src/macros.rs#L113)), `?` aborts the loop early, leaving remaining OS modifier keys (`Cmd`/`Shift`/`Ctrl`/`Alt`) stuck down! Also `Numpad*`, `Tab`, `Backspace`, and punctuation keys producible by `DeviceCard` key recorder are rejected as `Unsupported key`.
- **Fix:** Reuse a cached main/worker `Enigo` instance (or dispatch safely), release all pressed modifiers unconditionally before returning any error, and expand key mapping parity with `DeviceCard`'s recorder.

#### NAT-07 · `[minor]` `[Uncommitted]` Unused `ProjectorTauriEvent.ExternalScreenChanged` enum vs 2-second native polling
- **Locations:** [host-app/src/types/enums.ts](../../host-app/src/types/enums.ts#L142-L144), [host-app/src/components/Sidebar/sidebar-port-section.tsx](../../host-app/src/components/Sidebar/sidebar-port-section.tsx#L53-L68)
- **Problem:** `ProjectorTauriEvent.ExternalScreenChanged = "external-screen-changed"` was added in `enums.ts`, but neither `ExternalDisplayManager.swift` nor `lib.rs` ever emits it; instead `sidebar-port-section.tsx` polls `invoke("has_external_display")` on an interval.
- **Fix:** Either emit `external-screen-changed` from `screenDidConnect`/`screenDidDisconnect` in Swift via FFI callback and listen to `ProjectorTauriEvent.ExternalScreenChanged` (removing polling), or remove the dead enum.

#### NAT-08 · `[nit]` Clippy warning `redundant_pattern_matching` in `serial.rs`
- **Location:** [host-app/src-tauri/src/serial.rs](../../host-app/src-tauri/src/serial.rs#L233)
- **Problem:** `cargo clippy --all-targets` warns on `if let Err(_) = result` at `serial.rs:233`.
- **Fix:** Replace with `if result.is_err()`.

---

## Tier 3 — Frontend React 19 + TypeScript Findings (`host-app/src/`)

### Blockers

#### FE-01 · `[blocker]` `GuessPicture` never persists user changes to IndexedDB + conflicting `useEffect` overwrites `activeItems`
- **Locations:**
  - [host-app/src/modes/guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L15), [L197-L236](../../host-app/src/modes/guessPicture/index.ts#L197-L236), [L524-L654](../../host-app/src/modes/guessPicture/index.ts#L524-L654)
  - [host-app/src/services/pictureStorage.ts](../../host-app/src/services/pictureStorage.ts#L88) (`savePictureSets`)
- **Problem:**
  1. **Zero Persistence on Edit:** `savePictureSets` in `pictureStorage.ts:88` is **never imported or called anywhere** in `guessPicture/index.ts` or `picture-manager-modal.tsx`! Every category created/renamed/deleted, every uploaded & optimized image, every custom focal `zoomPoint`, and every JSON import lives exclusively in React RAM state and **disappears completely when the app reloads**.
  2. **Conflicting `useEffect` Overwrites `rebuildActiveItems()`:** Lines [221-223](../../host-app/src/modes/guessPicture/index.ts#L221-L223) run `rebuildActiveItems()` (which merges `primarySetId` + `secondarySetId`, shuffles when `randomizeOrder` is true, and slices to `totalRounds`), and immediately afterward lines [226-236](../../host-app/src/modes/guessPicture/index.ts#L226-L236) run a second `useEffect` on `[sets, activeSetId]` during `GuessPictureStatus.Idle` that unconditionally calls `setActiveItems([...activeSet.items])` — **wiping out** dual-category selection (`secondarySetId`), `randomizeOrder`, and `totalRounds` whenever `sets` loads or changes!
  3. **Broken JSON Export on WKWebView / iPad:** [`exportSetsToJson`](../../host-app/src/modes/guessPicture/index.ts#L632-L641) uses `<a download>` and calls `URL.revokeObjectURL(url)` synchronously on the very next line (and does not invoke Tauri's `save_json_file` command used by `guessMovie/index.ts:266`), failing silently in macOS/iPadOS WKWebView (same issue in [`useTeamManager.ts:619-627`](../../host-app/src/hooks/useTeamManager.ts#L619-L627)).
- **Fix:**
  - Persist `sets` via a debounced `savePictureSets(sets)` `useEffect` (guarded by an `isHydrated` flag after `loadPictureSets()` resolves).
  - Delete the redundant second `useEffect` at `guessPicture/index.ts:226-236` so `rebuildActiveItems()` is the single source of truth for `activeItems`.
  - Extract a shared `exportJsonFile(filename, jsonString)` helper invoking Tauri `save_json_file` with delayed `URL.revokeObjectURL` fallback, and use it across `guessMovie`, `guessPicture`, and `useTeamManager`.

#### FE-02 · `[blocker]` `[Uncommitted]` Compounded `4.0x` (400%) double-zoom on Projector View overflows spectator screen
- **Locations:**
  - [host-app/src/App.tsx](../../host-app/src/App.tsx#L165-L175)
  - [host-app/src/components/ProjectorView.tsx](../../host-app/src/components/ProjectorView.tsx#L185-L188)
  - [host-app/src/index.css](../../host-app/src/index.css#L140-L150)
- **Problem:**
  - In [App.tsx:167-168](../../host-app/src/App.tsx#L167-L168), when `isProjector` is true, the uncommitted code sets **both**:
    - `document.documentElement.style.fontSize = "${(projectorZoom || 2) * 100}%"` (scaling all Tailwind `rem` spacing, widths, and typography by `2x`), **AND**
    - `document.documentElement.style.setProperty("--projector-scale", "${projectorZoom || 1}")`, while [ProjectorView.tsx:186](../../host-app/src/components/ProjectorView.tsx#L186) + [index.css:148](../../host-app/src/index.css#L148) apply `transform: scale(var(--projector-scale, 1))` to `.projector-canvas` without reducing its layout dimensions!
  - At the default `projectorZoom = 2` (`App.tsx:73`), every element inside `.projector-canvas` renders at **`2.0 × 2.0 = 4.0x` (400%)** its base size and clips right/bottom off the 1080p/AirPlay viewport (violating [ipados-hig.md](../../.agents/rules/ipados-hig.md#L48-L51)).
- **Fix:**
  - Use **one** scaling mechanism — either root `fontSize = "${projectorZoom * 100}%"` (keeping natural flex/wrap reflow within `100vw × 100dvh`) OR inverse-sized canvas `width: calc(100% / var(--projector-scale))` with `font-size: 100%` — never both simultaneously.

---

### Majors

#### FE-03 · `[major]` Impure React 19 `setState` updaters break `WhackMole` score-limit victory & cause duplicate hardware/SFX side effects across 6 modes
- **Locations:**
  - [host-app/src/modes/whackMole/index.ts](../../host-app/src/modes/whackMole/index.ts#L179-L203)
  - [host-app/src/modes/firstWin/index.ts](../../host-app/src/modes/firstWin/index.ts#L70-L120)
  - [host-app/src/modes/pressAll/index.ts](../../host-app/src/modes/pressAll/index.ts#L107-L157)
  - [host-app/src/modes/hotPotato/index.ts](../../host-app/src/modes/hotPotato/index.ts#L71-L108)
  - [host-app/src/modes/fastestFinger/index.ts](../../host-app/src/modes/fastestFinger/index.ts#L192-L216)
  - [host-app/src/modes/elimination/index.ts](../../host-app/src/modes/elimination/index.ts#L227-L321)
- **Problem:**
  - **Broken `WhackMole` Score Limit:** In [`whackMole/index.ts:179-203`](../../host-app/src/modes/whackMole/index.ts#L179-L203), `let reachedLimit = false` is mutated *inside* `setMoleScore((prev) => ...)` ([L184](../../host-app/src/modes/whackMole/index.ts#L184)) and immediately read synchronously on [L196](../../host-app/src/modes/whackMole/index.ts#L196) (`if (reachedLimit)`). In React 19 (`package.json:25`), automatic batching applies to Tauri async event callbacks; because `useButtonBox`'s listener already enqueued `setBoxes(...)` on the same `"button-event"`, React defers `setMoleScore`'s updater until render — leaving `reachedLimit === false` on [L196](../../host-app/src/modes/whackMole/index.ts#L196) so the game spawns another mole instead of finishing at `moleScoreLimit`!
  - **Side Effects Inside Updaters:** All 6 mode files above invoke hardware serial commands (`serialReceiver.highlightWinner`, `lockBox`, `stageGo`, `restoreStandby`), `soundEngine.playSfx()`, ref mutations, and nested `setState` calls inside `setRoundStatus((prev) => ...)` updaters, causing double-execution under `<React.StrictMode>` ([main.tsx:7](../../host-app/src/main.tsx#L7)).
- **Fix:** Track authoritative synchronous FSM state in `useRef` mirrors (`roundStatusRef`, `moleScoreRef`) inside `serialReceiver.onButtonEvent` handlers, compute transitions synchronously outside `setState`, and keep `setState` calls pure.

#### FE-04 · `[major]` `[Uncommitted]` Projector window mounts full Operator hardware hooks (auto BLE/USB scan, duplicate `button-event` listener, Space/Esc pause)
- **Locations:** [host-app/src/App.tsx](../../host-app/src/App.tsx#L37-L55), [L76-L102](../../host-app/src/App.tsx#L76-L102), [L154-L162](../../host-app/src/App.tsx#L154-L162), [L286-L299](../../host-app/src/App.tsx#L286-L299)
- **Problem:**
  - `App()` unconditionally runs `useSerialConnection()` (whose mount `useEffect` triggers a 4-second `scan_ble_devices` BLE scan or USB port enumeration!), `useButtonBox()` (subscribing to Tauri `"button-event"` in the desktop projector webview and racing against `BroadcastChannel` `setBoxes(syncedState.boxes)`), `useAccessibilityPermission()` (polling `check_accessibility_permission` every 3 seconds), `useTeamManager()`, and the global `Space`/`Escape` `toggleMasterPause` listener **before** checking `if (isProjector)` at [L286](../../host-app/src/App.tsx#L286)!
  - Furthermore, inside the projector window `connection.isConnected` is always `false` (its local `useSerialConnection` never connected), yet `<ProjectorView isConnected={connection.isConnected} />` ([L293](../../host-app/src/App.tsx#L293)) passes that stale `false` instead of syncing `isConnected` from the operator window!
- **Fix:** Split `App.tsx` into a lightweight root router (`if (isProjector) return <ProjectorApp />; return <OperatorApp />;`) so `<ProjectorApp />` mounts **only** `useI18n` and `useProjectorSync` (including `isConnected` in `ProjectorSyncPayload`).

#### FE-05 · `[major]` `GuessMovie` & `GuessPicture` omit hardware button lockouts on buzz, and `GuessMovie` resets `isLockedOut` on previously failed teams
- **Locations:**
  - [host-app/src/modes/guessMovie/index.ts](../../host-app/src/modes/guessMovie/index.ts#L317-L370), [L514-L524](../../host-app/src/modes/guessMovie/index.ts#L514-L524)
  - [host-app/src/modes/guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L244-L276), [L475-L492](../../host-app/src/modes/guessPicture/index.ts#L475-L492)
- **Problem:**
  1. **Zero Hardware Feedback:** Neither `GuessMovie` nor `GuessPicture` sends any `serialReceiver` commands (`highlightWinner`, `lockOthers`, `lockBox`, `unlockAll`, `restoreStandby`) when a team buzzes in, locks out on a wrong answer, or starts a new item — leaving physical buttons unlocked and blinking default colors even while `status === Buzzed` or `team.isLockedOut === true`.
  2. **Stage Lockout Reset Bug in `GuessMovie`:** In [`markWrongAnswer`](../../host-app/src/modes/guessMovie/index.ts#L514-L524), when advancing to `nextStage` (`currentStage < 3`) and `stillAvailableTeams.length > 0` (e.g. Team A failed Stage 1, then Team B fails Stage 2 while Team C hasn't guessed yet), lines [L517-L520](../../host-app/src/modes/guessMovie/index.ts#L517-L520) execute `Object.keys(updated).forEach(id => { updated[id] = { ...updated[id], isLockedOut: false }; })` — **unlocking Team A and Team B** instead of keeping failed teams locked out until *all* teams are locked out (compare with `guessPicture/index.ts:479` and [02_gameplay_mechanics.md:236](../../docs/en/02_gameplay_mechanics.md#L236)).
  3. **Stopwatch `setInterval` Thrashing:** Both [`guessMovie/index.ts:382`](../../host-app/src/modes/guessMovie/index.ts#L382) and [`guessPicture/index.ts:296`](../../host-app/src/modes/guessPicture/index.ts#L296) include `elapsedTimeMs` in the `useEffect` dependency array of their stopwatch `setInterval`, tearing down and recreating the interval on every 50 ms / 100 ms tick!
- **Fix:** Drive `highlightWinner` / `lockBox` / `restoreStandby` on buzz/wrong-answer/stage transitions, remove the premature `isLockedOut = false` loop when `stillAvailableTeams.length > 0` in `guessMovie/index.ts:517-520`, and store `stageStartTimestamp - pausedElapsedMs` in a `useRef` so `elapsedTimeMs` is removed from the timer `useEffect` dependencies.

#### FE-06 · `[major]` `Elimination` plays `FalseStart` siren on valid Green **GO** signal and plays no sound on actual false starts
- **Location:** [host-app/src/modes/elimination/index.ts](../../host-app/src/modes/elimination/index.ts#L186), [L233-L259](../../host-app/src/modes/elimination/index.ts#L233-L259)
- **Problem:** When the countdown finishes and transitions to `RoundStatus.Active` (`GO` green signal), [L186](../../host-app/src/modes/elimination/index.ts#L186) calls `soundEngine.playSfx(SoundEffectType.FalseStart)` (blaring the error penalty buzzer on GO instead of `SoundEffectType.RoundStart`!), while actual false-start eliminations during `RoundStatus.Ready` ([L233-L259](../../host-app/src/modes/elimination/index.ts#L233-L259)) play **no SFX at all**.
- **Fix:** Play `SoundEffectType.RoundStart` at [L186](../../host-app/src/modes/elimination/index.ts#L186) and `SoundEffectType.FalseStart` inside the `prev === RoundStatus.Ready` branch at [L235](../../host-app/src/modes/elimination/index.ts#L235) (mirroring `fastestFinger/index.ts:127, 198`).

#### FE-07 · `[major]` Web Audio memory/node leaks & broken LFO vibrato in `soundEngine.ts` (1,018 lines > 800-line ceiling)
- **Locations:** [host-app/src/services/soundEngine.ts](../../host-app/src/services/soundEngine.ts#L141-L150), [L205-L214](../../host-app/src/services/soundEngine.ts#L205-L214), [L228-L236](../../host-app/src/services/soundEngine.ts#L228-L236), [L899-L908](../../host-app/src/services/soundEngine.ts#L899-L908)
- **Problem:**
  1. **`audioBufferCache` Key Mismatch Leak:** `playCustomDataUri` keys `this.audioBufferCache` by the multi-hundred-KB base64 `dataUri` string (`get(dataUri)` / `set(dataUri, decoded)` at [L141, L148](../../host-app/src/services/soundEngine.ts#L141-L148)), whereas `setCustomOverride` and `removeCustomOverride` call `this.audioBufferCache.delete(type)` ([L228, L233](../../host-app/src/services/soundEngine.ts#L228-L233)) passing `SoundEffectType` (e.g. `"winner_fanfare"`)! `delete(type)` **never matches**, leaking decoded PCM `AudioBuffer`s in RAM across custom audio swaps.
  2. **Disconnected `lfoGain` in `synthCartoonFun`:** At [L899-L908](../../host-app/src/services/soundEngine.ts#L899-L908), `lfoGain` is created (`gain = 25`), `lfo.connect(osc.frequency)` connects raw `±1 Hz` directly to `osc.frequency` bypassing `lfoGain` completely, and `lfoGain` is left orphaned.
  3. **Leaked `previewGain` Nodes:** `previewSfx` ([L207](../../host-app/src/services/soundEngine.ts#L207)) connects transient `previewGain` nodes permanently to `ctx.destination` without disconnecting after playback.
  4. **File Size:** At **1,018 lines**, `soundEngine.ts` exceeds the 800-line ceiling in [modular-architecture-and-file-size.md](../../.agents/rules/modular-architecture-and-file-size.md#L15).
- **Fix:** Key `audioBufferCache` by `SoundEffectType`, fix `lfo.connect(lfoGain); lfoGain.connect(osc.frequency);`, disconnect `previewGain` on `ended`/timeout, and split `soundEngine.ts` into `services/sound/{soundEngine.ts, packs/*.ts}`.

#### FE-08 · `[major]` Mode-switch hardware cleanup leaves LEDs black `(0,0,0)` & skips `RESTORE_STANDBY` when leaving `WhackMole`, `ColorMatch`, or `Simon`
- **Location:** [host-app/src/App.tsx](../../host-app/src/App.tsx#L264-L283)
- **Problem:** Switching away from `WhackMole` (which sets all boxes to `0,0,0` black on start), `ColorMatch`, or `Simon` into `PressAll`, `HotPotato`, `GuessMovie`, `GuessPicture`, or solo `FirstWin` only calls `unlockAll()` without calling `serialReceiver.restoreStandby()` or re-applying `applyColorPalette()`, leaving physical Button Boxes completely dark (`0,0,0`) in the newly selected mode!
- **Fix:** Call `await serialReceiver.restoreStandby()` (and `applyColorPalette(activePalette, false)` when appropriate) during mode transition cleanup in `App.tsx:264-283` before applying team colors if in Team Format.

---

### Minors & Nits

#### FE-09 · `[minor]` `[Uncommitted]` Oversized UI file `GeneralSettingsModal.tsx` (819 lines > 800-line ceiling) + 600–800 line watch-zone hotspots
- **Locations:**
  - [host-app/src/components/Settings/GeneralSettingsModal.tsx](../../host-app/src/components/Settings/GeneralSettingsModal.tsx#L1-L819) (`819` lines — **exceeds 800**)
  - Watch-zone (`600–800` lines): [guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts) (`698`), [useTeamManager.ts](../../host-app/src/hooks/useTeamManager.ts) (`668`), [picture-manager-modal.tsx](../../host-app/src/components/PictureManager/picture-manager-modal.tsx) (`654`), [guessMovie/index.ts](../../host-app/src/modes/guessMovie/index.ts) (`606`), [useI18n.ts](../../host-app/src/hooks/useI18n.ts) (`1,163` — data dictionary).
- **Fix:** Extract `GeneralSettingsModal/` sub-tabs (`general-tab.tsx`, `lighting-tab.tsx`, `audio-tab.tsx`, `naming-tab.tsx`) per [modular-architecture-and-file-size.md](../../.agents/rules/modular-architecture-and-file-size.md#L21-L39).

#### FE-10 · `[minor]` Raw string literals & hardcoded Russian defaults violate localization policy (`code-standards.md` §1)
- **Locations:**
  - [host-app/src/modes/guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L40-L92) (Russian default category/item titles `"Знаменитости"`, `"Животные"`, `"Альберт Эйнштейн"` shown even in English UI), [L527](../../host-app/src/modes/guessPicture/index.ts#L527) (`"Новая категория"`)
  - [host-app/src/components/PictureManager/picture-manager-modal.tsx](../../host-app/src/components/PictureManager/picture-manager-modal.tsx#L257) (`"{totalPicturesCount} items"`), [L261](../../host-app/src/components/PictureManager/picture-manager-modal.tsx#L261) (`"Organize picture collections..."`)
  - [host-app/src/components/IpadToolbar.tsx](../../host-app/src/components/IpadToolbar.tsx#L183) (`title="Switch Language"`)
  - [host-app/src/components/Sidebar/sidebar-port-section.tsx](../../host-app/src/components/Sidebar/sidebar-port-section.tsx#L112) (`[Uncommitted]` inline `language === "ru" ? "назад" : "ago"`)
  - [host-app/src/components/Settings/GeneralSettingsModal.tsx](../../host-app/src/components/Settings/GeneralSettingsModal.tsx#L366) (`"1920x1080 Full HD / 4K"`)
  - [host-app/src/App.tsx](../../host-app/src/App.tsx#L121) & [ProjectorView.tsx](../../host-app/src/components/ProjectorView.tsx#L81) (`"QUEST SPECTATOR"`)
  - [host-app/src/hooks/useButtonBox.ts](../../host-app/src/hooks/useButtonBox.ts#L16), [L180](../../host-app/src/hooks/useButtonBox.ts#L180) (`Button #${id}`) and ~15 English status/error log strings in [useSerialConnection.ts](../../host-app/src/hooks/useSerialConnection.ts#L60-L234)
- **Fix:** Move all UI copy into `useI18n.ts` (`en` + `ru`) and provide bilingual titles (`title_en` / `title_ru` or localized default seed generator) for default `GuessPicture` sets.

#### FE-11 · `[minor]` String-literal unions, magic event strings, and `t: (key: any) => string` violate TypeScript `enum` & strict typing rules (`code-standards.md` §2)
- **Locations:**
  - `t: (key: any) => string` across **36 component prop interfaces** (e.g., [modes/config.ts:160](../../host-app/src/modes/config.ts#L160), [ProjectorView.tsx:21](../../host-app/src/components/ProjectorView.tsx#L21)) instead of exporting `TranslationKey` / `TranslateFn` from `useI18n.ts` — completely disabling compile-time typo checking on `t("...")` calls!
  - String union types instead of enums in `src/types/enums.ts`: `ConnectionMode = "serial" | "ble"` ([useSerialConnection.ts:18](../../host-app/src/hooks/useSerialConnection.ts#L18)), `MovieCategory = 'all' | 'movie' | 'series' | 'cartoon'` ([guessMovie/index.ts:8](../../host-app/src/modes/guessMovie/index.ts#L8)), `simonPhase: "idle" | "playback" | "player"` ([modes/types.ts:154](../../host-app/src/modes/types.ts#L154)), `roundResult === "SUCCESS"` ([simon/admin-controls.tsx:137](../../host-app/src/components/modes/simon/admin-controls.tsx#L137)), and `"PRESSED_DOWN"` magic literal ([guessMovie/index.ts:323](../../host-app/src/modes/guessMovie/index.ts#L323), [guessPicture/index.ts:249](../../host-app/src/modes/guessPicture/index.ts#L249)) instead of `ButtonHardwareAction.PressedDown`.
- **Fix:** Export `export type TranslationKey = keyof typeof translations.en; export type TranslateFn = (key: TranslationKey) => string;` from `useI18n.ts`, and promote `ConnectionMode`, `MovieCategory`, `SimonPhase`, and `LanguageCode` into `src/types/enums.ts`.

#### FE-12 · `[minor]` iPadOS HIG violations: `< 44×44 pt` touch targets, hover-only picture actions, and blocking `alert()` dialogs
- **Locations:**
  - Hover-only edit/delete buttons (`opacity-0 group-hover:opacity-100` + `h-7 w-7` = 28×28 pt) in [picture-manager-modal.tsx:493-515](../../host-app/src/components/PictureManager/picture-manager-modal.tsx#L493-L515) — **unreachable on touch-only iPad without trackpad**!
  - Blocking `alert(...)` calls in [picture-manager-modal.tsx:215-217](../../host-app/src/components/PictureManager/picture-manager-modal.tsx#L215-L217).
  - Sub-44 pt controls on iPad toolbar & settings: `h-8` / `h-9 w-9` (32–36 pt) in [IpadToolbar.tsx:86-185](../../host-app/src/components/IpadToolbar.tsx#L86-L185), `h-6 w-6` (24 pt) scan button in [sidebar-port-section.tsx:96](../../host-app/src/components/Sidebar/sidebar-port-section.tsx#L96), `h-8 w-8` zoom buttons in `[Uncommitted]` [GeneralSettingsModal.tsx:388-408](../../host-app/src/components/Settings/GeneralSettingsModal.tsx#L388-L408), `h-8` buttons in [DeviceGrid.tsx:97-155](../../host-app/src/components/DeviceGrid.tsx#L97-L155), `h-7` format toggle in [ModeSelector.tsx:78-97](../../host-app/src/components/ModeSelector.tsx#L78-L97).
- **Fix:** Make picture card actions visible on touch (`@media (hover: none)` / `pointer-coarse:opacity-100`), replace `alert()` with inline status banners/toasts, and raise interactive controls on iPad to `min-h-11 min-w-11` (`44×44 pt`).

#### FE-13 · `[minor]` Unclosed `IDBDatabase` handles & unbounded `logs[]` array growth
- **Locations:**
  - [host-app/src/services/pictureStorage.ts](../../host-app/src/services/pictureStorage.ts#L19-L115) & [host-app/src/services/customSoundStorage.ts](../../host-app/src/services/customSoundStorage.ts#L18-L108)
  - [host-app/src/hooks/useSerialConnection.ts](../../host-app/src/hooks/useSerialConnection.ts#L42-L46) (`addLog`)
- **Problem:**
  - Both IndexedDB services open a fresh `IDBDatabase` connection on every read/write/delete call without ever calling `db.close()` on `tx.oncomplete` / `tx.onerror` (blocking future schema version upgrades and leaking handles).
  - `useSerialConnection.ts:44` appends `[...prev, ...]` to `logs` with **no length cap** (`Console.tsx` only slices the rendered view), accumulating tens of thousands of strings during long party events with `PING`/`PONG` traffic.
- **Fix:** Close `db.close()` in `tx.oncomplete`/`tx.onerror` (or reuse a singleton `Promise<IDBDatabase>`), and cap `logs` in `addLog` to the latest 300 entries (`prev.slice(-299)`).

#### FE-14 · `[minor]` `useProjectorSync` serializes multi-megabyte base64 `GuessPicture` `sets` across `BroadcastChannel` / `postMessage` every 50–100 ms
- **Locations:**
  - [host-app/src/modes/guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L676-L695)
  - [host-app/src/hooks/useProjectorSync.ts](../../host-app/src/hooks/useProjectorSync.ts#L140-L154)
- **Problem:** During active `GuessPicture` rounds, `elapsedTimeMs` updates every 100 ms (`guessPicture/index.ts:285`). Every tick triggers `onGameStateChange` with the **entire** `sets` and `activeItems` arrays (containing optimized base64 JPEG data URIs of every uploaded picture!), JSON-stringifying megabytes over `invoke("sync_projector_state", { payloadJson })` into Swift `evaluateJavaScript` 10 times per second on iPad!
- **Fix:** Send only the current `currentPicture` (`imageUrl`, `title`, `zoomPoint`, `setName`), `totalItemsCount`, `primarySetName`, and `secondarySetName` inside `GameStateSync["guessPictureState"]` instead of full `sets` and `activeItems` catalogues, and render locally computed stopwatch time on the projector from a synced `stageStartedAt` timestamp.

#### FE-15 · `[minor]` `serialReceiver.onButtonEvent` listener breaks on transient `NaN` `boxId` & `isMasterPausedRef` resets on reconnect
- **Locations:** [host-app/src/services/serialReceiver.ts](../../host-app/src/services/serialReceiver.ts#L115-L120); [host-app/src/hooks/useButtonBox.ts](../../host-app/src/hooks/useButtonBox.ts#L156), [L325](../../host-app/src/hooks/useButtonBox.ts#L325)
- **Problem:** `parseInt(parts[1], 10)` in `serialReceiver.ts:116` emits `boxId: NaN` if a corrupted serial line lacks a numeric ID (creating a phantom `Button #NaN` card in `useButtonBox.ts:173`). Also `setIsMasterPaused(false)` on disconnect (`useButtonBox.ts:156`) forgets to reset `isMasterPausedRef.current = false`.
- **Fix:** Guard `if (!Number.isInteger(boxId) || boxId < 1 || boxId > 10) return;` in `serialReceiver.ts:116` and reset `isMasterPausedRef.current = false` at `useButtonBox.ts:156`.

#### FE-16 · `[minor]` Single monolithic `828.12 kB` JS bundle & ineffective dynamic import in `guessMovie/index.ts`
- **Location:** [host-app/src/modes/guessMovie/index.ts](../../host-app/src/modes/guessMovie/index.ts#L266)
- **Problem:** `npm run build` warns that the main bundle is `828.12 kB` (`> 500 kB`) and `await import("@tauri-apps/api/core")` in `guessMovie/index.ts:266` is ineffective because `@tauri-apps/api/core` is statically imported elsewhere. Also `DEFAULT_MOVIES` (300+ bilingual movie records) and heavy modals (`MovieManager`, `PictureManager`, `GeneralSettingsModal`) are eagerly bundled into startup JS even for the lightweight projector webview.
- **Fix:** Lazy-load heavy modals and mode admin/presenter views (`React.lazy`) and replace the dynamic `@tauri-apps/api/core` import with a static import.

#### FE-17 · `[nit]` Dead Vite/Tauri template stylesheet `host-app/src/App.css`
- **Location:** [host-app/src/App.css](../../host-app/src/App.css#L1-L116)
- **Problem:** `App.css` (116 lines of boilerplate Vite light/dark styles) is never imported anywhere.
- **Fix:** Delete `host-app/src/App.css`.

#### FE-18 · `[nit]` Hardcoded `#8b5cf6` / `#3b82f6` hex fallbacks in mode components
- **Locations:** [simon/admin-controls.tsx:104](../../host-app/src/components/modes/simon/admin-controls.tsx#L104), [DeviceGrid.tsx:188](../../host-app/src/components/DeviceGrid.tsx#L188)
- **Fix:** Centralize default box fallback color constants in `src/modes/config.ts`.

#### FE-19 · `[nit]` `ColorMatch` interval timer does not pause during Master Pause (`PAUSE_ALL`)
- **Location:** [host-app/src/modes/colorMatch/index.ts](../../host-app/src/modes/colorMatch/index.ts#L86-L103)
- **Problem:** Pressing `Space` (`PAUSE_ALL`) pauses hardware LEDs, but `ColorMatch` (`setInterval`), `FastestFinger` (`setTimeout`), `HotPotato` (`setTimeout`), and `WhackMole` (`setTimeout`) timers continue ticking in JS and overwrite hardware LEDs on the next cycle!
- **Fix:** Pass `isMasterPaused` into active timed mode hooks (or gate `serialReceiver` stage commands while paused and freeze mode timers).

---

## Tier 4 — Cross-Tier Protocol, Security & Documentation Findings

#### SEC-01 · `[major]` Disabled Content Security Policy (`"csp": null`) combined with external image URL imports
- **Locations:** [host-app/src-tauri/tauri.conf.json](../../host-app/src-tauri/tauri.conf.json#L21), [host-app/src/modes/guessPicture/index.ts](../../host-app/src/modes/guessPicture/index.ts#L646-L654)
- **Problem:** `tauri.conf.json` sets `"csp": null`, disabling Content Security Policy across both the privileged Operator window (which has Tauri IPC access to OS keystroke injection, filesystem JSON writes, BLE, and USB Serial) and the Projector window, while `GuessPicture` JSON import accepts arbitrary untrusted `imageUrl` strings without URL scheme validation (`data:image/...` or `https://`).
- **Fix:** Enable a restrictive CSP in `tauri.conf.json` (`default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src ipc: http://ipc.localhost`) and validate imported `PictureSet` / `MovieItem` schemas and URL schemes (`data:image/` or `https:`) on JSON import.

#### XTIER-01 · `[major]` Extensive Code-vs-Documentation drift across `docs/en/01..05_*.md` (see full table below)
- **Locations:** [01_architecture.md](../../docs/en/01_architecture.md), [02_gameplay_mechanics.md](../../docs/en/02_gameplay_mechanics.md), [03_serial_protocol.md](../../docs/en/03_serial_protocol.md), [04_setup_and_build.md](../../docs/en/04_setup_and_build.md), [05_configuration.md](../../docs/en/05_configuration.md) (and `docs/ru/` counterparts)
- **Problem:** At least 15 concrete protocol, scoring, FSM, version, and bundle-ID discrepancies exist between `docs/{en,ru}/` and the source code (detailed verbatim below), violating the **Code as Truth** rule in [AGENTS.md](../../.agents/AGENTS.md#L97).
- **Fix:** Delegate synchronous EN + RU documentation updates to `spec-writer` after resolving FW-01/FW-02/NAT-01.

#### XTIER-02 · `[minor]` Memory Bank & Technical Debt files not yet bootstrapped beyond `docs/memory-bank/README.md`
- **Location:** [docs/memory-bank/README.md](../../docs/memory-bank/README.md)
- **Problem:** [AGENTS.md](../../.agents/AGENTS.md#L9-L14) references `active-context.md`, `glossary.md`, `conventions-and-patterns.md`, `gotchas.md`, `decisions.md`, `features/*.md`, and `docs/technical-debt.md`, none of which exist on disk yet.
- **Fix:** Invoke `memory-bank-curator` (Mode C / bootstrap) and initialize `docs/technical-debt.md` from the `Suggested Tech-Debt Entries` section below.

---

## Code-vs-Docs Discrepancies

| # | Topic | Documented Behavior (`docs/en/`) | Actual Code Behavior | Citation |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **App Version & React Version** | Docs headers state `Version: 0.1.5` and `React 18` ([01_architecture.md:3, 16](../../docs/en/01_architecture.md#L3)) | Version is `0.1.7` (`package.json`, `Cargo.toml`, `tauri.conf.json`) running **React 19.3.0** | [package.json:4, 25](../../host-app/package.json#L4) |
| 2 | **iOS Bundle Identifier** | `pro.levshitsvv.hello-party-quest` ([04_setup_and_build.md:142](../../docs/en/04_setup_and_build.md#L142)) | `com.levshitsvv.quest-hub` | [tauri.conf.json:5](../../host-app/src-tauri/tauri.conf.json#L5) |
| 3 | **BLE GATT Chunking** | Claims Rust chunks outgoing BLE commands into `<= 20-byte` MTU slices ([01_architecture.md:166](../../docs/en/01_architecture.md#L166)) | `send_ble_cmd` sends the entire string in a single `write(..., WithoutResponse)` call | [ble.rs:247](../../host-app/src-tauri/src/ble.rs#L247) |
| 4 | **ESP-NOW `ConfigPacket` Hex Examples & Opcodes** | Shows 5-byte hex dumps (`03 00 80 FF 01`) and Hub sending `cmd: 1 [SET_COLOR]` ([03_serial_protocol.md:162, 178-192](../../docs/en/03_serial_protocol.md#L162)) | `ConfigPacket` is **6 bytes** (`command, r, g, b, assigned_id, anim_mode`); Hub only ever sends `cmd: 2` or `3`; Button Box checks undocumented `cmd == 5` | [firmware-receiver/src/main.cpp:981](../../firmware-receiver/src/main.cpp#L981), [firmware-button-box/src/main.cpp:261](../../firmware-button-box/src/main.cpp#L261) |
| 5 | **`STAGE_READY` Semantics** | Docs claim `STAGE_READY` **locks** all boxes in dim orange `(255, 80, 0)` ([03_serial_protocol.md:117](../../docs/en/03_serial_protocol.md#L117), [02_gameplay_mechanics.md:187](../../docs/en/02_gameplay_mechanics.md#L187)) | `STAGE_READY` **unlocks** (`locked = false`) all boxes in red `(255, 0, 0)` `ANIM_PULSE` so false-start presses are transmitted to the host! | [firmware-receiver/src/main.cpp:594-605](../../firmware-receiver/src/main.cpp#L594-L605) |
| 6 | **Serial `SYSTEM_MSG` & `ANIM` Responses** | Docs list `SYSTEM_MSG:Box <id> anim set...`, `PAUSE_ALL executed` (`30,30,30`), `STAGE_READY executed`, `SOLO_ACTIVE box <id>` ([03_serial_protocol.md:107-125](../../docs/en/03_serial_protocol.md#L107-L125)) | Hub emits `BOX_ID:<id>:ANIM:<name>`, `PAUSE_ALL_ACTIVE` (`60,45,10`), `RESUME_ALL_COMPLETE`, `STAGE_READY_ACTIVE`, `STAGE_GO_ACTIVE`, `STANDBY_RESTORED`, `WINNER_HIGHLIGHTED:<id>`, `SOLO_ACTIVE:<id>`, `PROBE_ACTIVE:<id>`, `PROBE_RESTORED`, `BOX_ID:<id>:CONNECTED`, and supports undocumented `CLEAR_DEVICES` | [firmware-receiver/src/main.cpp:365, 521-873](../../firmware-receiver/src/main.cpp#L521-L873) |
| 7 | **Button Box Connection-Loss Warning Pulse & Breathing Curve** | Claims `connectionEstablished = false` triggers a FastLED warning pulse ([03_serial_protocol.md:206](../../docs/en/03_serial_protocol.md#L206)) and `beatsin8(15, 15, 110)` ([01_architecture.md:148](../../docs/en/01_architecture.md#L148), [05_configuration.md:78](../../docs/en/05_configuration.md#L78)) | `connectionEstablished` is never read (no warning pulse exists); `ANIM_BREATHING` uses `beatsin8(16, 18, 100)` | [firmware-button-box/src/main.cpp:28, 376](../../firmware-button-box/src/main.cpp#L376) |
| 8 | **Grand Prix Points Table** | `1st: +25, 2nd: +18, 3rd: +15, 4th: +12, 5th: +10, 6th: +8, Disq: 0` ([02_gameplay_mechanics.md:260-269](../../docs/en/02_gameplay_mechanics.md#L260-L269)) | `GRAND_PRIX_POINTS = [100, 60, 30, 10]` (`0` for 5th+) | [useTeamManager.ts:182-187](../../host-app/src/hooks/useTeamManager.ts#L182-L187) |
| 9 | **Trivia Stage Scoring (`GuessMovie` / `GuessPicture`)** | Stage 1 = `+150 pts`, Stage 2 = `+100 pts`, Stage 3 = `+50 pts` ([02_gameplay_mechanics.md:229-231, 256](../../docs/en/02_gameplay_mechanics.md#L229-L231)) | Stage 1 = `+3 pts`, Stage 2 = `+2 pts`, Stage 3 = `+1 pt` | [guessMovie/index.ts:385](../../host-app/src/modes/guessMovie/index.ts#L385), [guessPicture/index.ts:369](../../host-app/src/modes/guessPicture/index.ts#L369) |
| 10 | **`GuessMovie` 10-Second Answer Timer** | "The first team to buzz gets **10 seconds** to answer verbally" ([02_gameplay_mechanics.md:234](../../docs/en/02_gameplay_mechanics.md#L234)) | No 10-second answer countdown exists in `GuessMovie` (or `GuessPicture`) | [guessMovie/index.ts:317-382](../../host-app/src/modes/guessMovie/index.ts#L317-L382) |
| 11 | **`GuessPicture` Tiles Reveal Mode** | Lists `(Zoom, Blur, Tiles)` ([02_gameplay_mechanics.md:84](../../docs/en/02_gameplay_mechanics.md#L84)) | Only `Zoom`, `Blur`, and `Random` exist (`PictureRevealMode`); `Tiles` is not implemented | [enums.ts:29-33](../../host-app/src/types/enums.ts#L29-L33) |
| 12 | **`Simon` Playback Timing** | "Each step in sequence lights up its target button for `650 ms` before turning off for `250 ms`" ([02_gameplay_mechanics.md:150](../../docs/en/02_gameplay_mechanics.md#L150)) | Playback is **manual** — operator clicks `simonAdvance` (`Next Step`) and `startPlayerPhase` (`Start Player Turn`); no automatic 650 ms timer exists | [simon/index.ts:87-115](../../host-app/src/modes/simon/index.ts#L87-L115), [simon/admin-controls.tsx:141-152](../../host-app/src/components/modes/simon/admin-controls.tsx#L141-L152) |
| 13 | **`Whack-a-Mole` Respawn Delay & Color** | "Mole lights up bright orange-green" & "next mole spawns immediately" ([02_gameplay_mechanics.md:204-207](../../docs/en/02_gameplay_mechanics.md#L204-L207)) | Mole lights orange `(255, 100, 0)` and waits a random `500–5000 ms` delay before spawning the next mole | [whackMole/index.ts:114, 129](../../host-app/src/modes/whackMole/index.ts#L114) |

---

## Doc / DoD 10-Point Cross-Tier Checklist

| # | Audit Dimension ([checklist.md](../../.agents/agents/architect-reviewer/checklist.md)) | Status | Summary |
| :---: | :--- | :---: | :--- |
| 1 | **Protocol Integrity** | ❌ Fail | Packed structs (`5B` / `6B`) & length guards (`len != sizeof(...)`) are solid, but FW-01 (`LOCK` ignoring RGB), FW-02 (`box_id=0`), FW-03 (unsynchronized callbacks + `delay(10)`), and FW-05 (BLE RX chunk splitting) break protocol behavior. |
| 2 | **Radio Coexistence** | ⚠️ Partial | Both firmwares lock Wi-Fi Channel 1 (`esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)`) and Receiver enables `WIFI_PS_MIN_MODEM`, but blocking `delay(10)` + NVS writes inside `onDataRecv` (FW-03) and missing `BLEDevice::setMTU(247)` (FW-05) degrade coexistence. |
| 3 | **Native Lifecycle & Concurrency** | ❌ Fail | `ble.rs` aborts `task_handle` on disconnect, but suffers from `subscribe`/session ordering & reconnect races (NAT-03), `serial.rs` reader reconnect race & `.unwrap()`s (NAT-04), and `ExternalDisplayManager.swift` off-main-thread UIKit calls (NAT-02). |
| 4 | **Multi-WebView & Projector Sync** | ❌ Fail | Dual-bridge architecture (`BroadcastChannel` + `WKScriptMessageHandler`) works, but `[Uncommitted]` double-zoom (`4x`, FE-02), operator hooks running inside projector window (FE-04), hot-plug bridge gap (NAT-02), and 10 Hz base64 payload sync (FE-14) require fixes. |
| 5 | **Game Mode FSM Soundness** | ❌ Fail | Impure React 19 `setState` updaters break `WhackMole` score limit (FE-03), `GuessPicture` loses persistence & overwrites `activeItems` (FE-01), `GuessMovie` resets lockouts (FE-05), and `Elimination` swaps `FalseStart` SFX (FE-06). |
| 6 | **Code Standards & Type Safety** | ⚠️ Partial | Zero `@ts-ignore`, zero compiler errors, strong `enums.ts` foundation — but `t: (key: any) => string` in 36 files, remaining string unions (FE-11), and ~25 raw strings / Russian defaults (FE-10) remain. |
| 7 | **Security & OS Boundaries** | ❌ Fail | Enigo keystrokes fire across **all** game modes without gating + `set_hotkey` IPC mismatch (NAT-01), and `"csp": null` disables CSP (SEC-01). |
| 8 | **Power, Memory & Performance** | ❌ Fail | 500 ms wake-up `delay(500)` on Button Box (FW-06), `soundEngine` `AudioBuffer` cache leak (FE-07), unclosed `IDBDatabase` handles & unbounded `logs[]` (FE-13), 10 Hz base64 IPC sync (FE-14). |
| 9 | **Documentation Parity** | ❌ Fail | 13 significant Code-vs-Docs discrepancies across `docs/en/01..05_*.md` (XTIER-01) requiring `spec-writer` sync in both `docs/en/` and `docs/ru/`. |
| 10 | **Modular Architecture & File Size** | ❌ Fail | 3 non-dictionary files exceed the 800-line ceiling: `soundEngine.ts` (`1,018`), `firmware-receiver/src/main.cpp` (`990`), and `[Uncommitted]` `GeneralSettingsModal.tsx` (`819`). |

---

## Verification Run

- `cd host-app && npm run build` (`tsc && vite build`): **PASS** (`0` TS errors, built in `1.05s`; Vite emitted chunk-size warning `dist/assets/index-BgUu51Sr.js 828.12 kB` and `[INEFFECTIVE_DYNAMIC_IMPORT]` on `src/modes/guessMovie/index.ts` importing `@tauri-apps/api/core.js`).
- `cd host-app/src-tauri && cargo check --all-targets`: **PASS** (`0` errors, `0` warnings, `1.48s`).
- `cd host-app/src-tauri && cargo clippy --all-targets`: **PASS with 1 warning** (`src/serial.rs:233:32` — `clippy::redundant_pattern_matching` on `if let Err(_) = result`).
- `useI18n.ts` EN↔RU key parity check (Node script): **PASS** (`552` EN keys, `552` RU keys, `0` missing in either locale, `0` duplicate keys).
- `pio run -d firmware-receiver && pio run -d firmware-button-box`: **SKIPPED (Sandbox)** — PlatformIO (`6.1.19`) blocked by macOS sandbox `PermissionError` reading `~/.platformio/appstate.json`; firmware audited 100% statically line-by-line.

---

## Strengths

1. **Clean Packed Binary Framing & Deep-Sleep Engineering Foundation:** Both firmwares define matching `__attribute__((packed))` `ButtonPacket` (5 B) and `ConfigPacket` (6 B) structs with strict `if (len != sizeof(...)) return;` validation, explicit Wi-Fi Channel 1 pinning (`esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)`), `WIFI_PS_MIN_MODEM` radio coexistence on the Receiver Hub, and proper ESP32-C3 RTC GPIO wake-up configuration (`esp_deep_sleep_enable_gpio_wakeup`) on `GPIO 3`.
2. **Dual-Platform Spectator Architecture:** `useProjectorSync.ts` + `ExternalDisplayManager.swift` cleanly bridge desktop `BroadcastChannel` multi-window sync and iPadOS dual-`WKWebView` `WKScriptMessageHandler` sync behind a single unified React hook (`useProjectorSync`), including an automatic modal presenter fallback on single-screen iPads.
3. **100% EN/RU Dictionary Key Parity & Zero Compiler Warnings in TS:** `useI18n.ts` maintains exact 1:1 parity across all `552` translation keys (`0` missing, `0` duplicates), and strict TypeScript (`~7.0.2`) compiles all 11 game modes and UI components cleanly with zero `@ts-ignore` directives.
4. **Rich Procedural Web Audio Engine & Image Optimizer:** Zero-dependency procedural Web Audio synthesis across 6 sound packs in `soundEngine.ts` and client-side Canvas resize/JPEG compression in `imageOptimizer.ts` avoid external media asset bloat.

---

## Suggested Tech-Debt Entries (for `docs/technical-debt.md`)

| ID | Severity | Tier | Summary | Target Files |
| :--- | :---: | :--- | :--- | :--- |
| **TD-001** | Blocker | Firmware | Fix `LOCK` (`cmd=2`) ignoring RGB/animation payloads & forcing solid RED `(255,0,0)` on `PROBE`, `SOLO_ACTIVE`, `PAUSE_ALL`, and `HIGHLIGHT_WINNER` (FW-01) | `firmware-button-box/src/main.cpp`, `firmware-receiver/src/main.cpp` |
| **TD-002** | Blocker | Firmware | Fix off-by-zero `box_id = 0` assignment on first paired Button Box in `registerDevice()` (FW-02) | `firmware-receiver/src/main.cpp` |
| **TD-003** | Blocker | Rust + TS | Fix `set_hotkey` vs `update_hotkey_map` IPC mismatch and gate Enigo OS macro keystrokes strictly to `GameMode.Simple` (NAT-01) | `host-app/src-tauri/src/serial.rs`, `host-app/src/hooks/useButtonBox.ts`, `host-app/src/App.tsx` |
| **TD-004** | Blocker | Frontend | Wire `savePictureSets()` persistence in `GuessPicture`, remove duplicate `activeItems` `useEffect`, and unify Tauri JSON export (FE-01) | `host-app/src/modes/guessPicture/index.ts`, `host-app/src/hooks/useTeamManager.ts` |
| **TD-005** | Blocker | Frontend | Fix compounded `4.0x` double-zoom (`fontSize` × `transform: scale`) on Projector View (FE-02) | `host-app/src/App.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/index.css` |
| **TD-006** | Major | Firmware | Move ESP-NOW RX & BLE RX processing onto FreeRTOS queues in `loop()`, remove `delay(10)` in `broadcastOutput`, and buffer fragmented BLE RX chunks + `setMTU(247)` (FW-03, FW-05) | `firmware-receiver/src/main.cpp` |
| **TD-007** | Major | Firmware | Reuse inactive `registry[]` slots on `UNREGISTER` and call `esp_now_del_peer()` on unregister/reset/MAC update (FW-04) | `firmware-receiver/src/main.cpp` |
| **TD-008** | Major | Firmware | Skip `delay(500)` on GPIO deep-sleep wake-up and make callback state atomic in Button Box firmware (FW-06) | `firmware-button-box/src/main.cpp` |
| **TD-009** | Major | Swift + Rust | Dispatch `has_external_display` on main thread, attach projector bridge on hot-plug, fix `UIButton.Configuration` ordering, and resolve BLE/Serial reconnect races (NAT-02, NAT-03, NAT-04) | `ExternalDisplayManager.swift`, `ble.rs`, `serial.rs` |
| **TD-010** | Major | Frontend | Refactor impure `setState` updaters across 6 modes (fixing `WhackMole` score limit), split `<ProjectorApp />` from `<OperatorApp />`, fix `GuessMovie` lockout & `Elimination` SFX (FE-03..FE-06) | `host-app/src/modes/*/index.ts`, `host-app/src/App.tsx` |
| **TD-011** | Major | Frontend + FW | Split files exceeding the 800-line ceiling: `soundEngine.ts` (1,018), `firmware-receiver/src/main.cpp` (990), and `GeneralSettingsModal.tsx` (819), and fix `audioBufferCache` leak (FW-07, FE-07, FE-09) | `soundEngine.ts`, `firmware-receiver/src/main.cpp`, `GeneralSettingsModal.tsx` |
| **TD-012** | Major | Security | Enable restrictive CSP in `tauri.conf.json` and validate imported JSON schemas/URLs (SEC-01) | `host-app/src-tauri/tauri.conf.json`, `guessPicture/index.ts`, `guessMovie/index.ts` |
| **TD-013** | Minor | Frontend | Type `t: TranslateFn` (`keyof typeof translations.en`) across all 36 components, localize remaining raw strings, fix iPad `<44pt` touch targets & hover-only picture buttons, close `IDBDatabase` handles, and slim projector sync payload (FE-10..FE-16) | `host-app/src/**` |
| **TD-014** | Major | Docs | Synchronize `docs/en/01..05_*.md` and `docs/ru/01..05_*.md` with `v0.1.7` code constants, scoring tables, serial responses, and bundle ID (XTIER-01) | `docs/en/*.md`, `docs/ru/*.md` |

---

## Memory Notes

- **Stale / Missing Memory Bank:** `docs/memory-bank/` currently contains only `README.md`; `active-context.md`, `glossary.md`, `conventions-and-patterns.md`, `gotchas.md`, `decisions.md`, `features/*.md`, and `docs/technical-debt.md` have not been created yet (`memory-bank-curator` bootstrap needed).
- **Gotchas Discovered:**
  - `firmware-button-box` ignores `r,g,b,anim_mode` whenever `ConfigPacket.command == 2` (`LOCK`) and forces solid `CRGB(255,0,0)` in `STATE_IDLE` when `isLocked == true`, while `firmware-receiver` only ever sends `command = 2` or `3` — turning `PROBE`, `SOLO_ACTIVE`, and `PAUSE_ALL` boxes solid red instead of off/dim.
  - `firmware-receiver` `registerDevice()` assigns `box_id = 0` when pairing a factory-new Button Box (`boxId = 0`) against an empty registry.
  - `host-app/src-tauri/src/serial.rs` triggers `macros::trigger_macro` (`enigo` keystrokes, defaulting boxes `0..9` to `'0'..'9'`) on **every** `PRESSED` event across all game modes, and frontend `setHotkey` calls `"set_hotkey"` while Rust exposes `"update_hotkey_map"`.
  - React 19 (`19.3.0`) automatic batching defers `setState(prev => ...)` updaters inside Tauri event listeners when a prior listener (`useButtonBox`) already queued state updates — synchronous flag reads after `setMoleScore(prev => ...)` (`whackMole/index.ts:196`) silently fail.
  - `pictureStorage.ts`'s `savePictureSets()` is never called after initial seed/migration, and `guessPicture/index.ts` has two competing `useEffect`s on `activeItems`.
  - `AirPlayManager.swift` no longer exists; iPad external display + modal fallback is handled by `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift` (`com.levshitsvv.quest-hub`).
- **Oversized Files (>800 lines):** `host-app/src/services/soundEngine.ts` (1,018), `firmware-receiver/src/main.cpp` (990), `host-app/src/components/Settings/GeneralSettingsModal.tsx` (819, uncommitted).
