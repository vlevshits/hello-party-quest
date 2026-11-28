# System Architecture & Technical Design

> **Project**: Hello Party Quest (Quest Hub)  
> **Version**: v0.1.7  
> **Target Platforms**: iPadOS (iOS 17+), macOS (12+), ESP32-WROOM-32 (Hub), ESP32-C3 SuperMini (Wireless Button Remotes)

---

## 1. High-Level Architecture Overview

**Hello Party Quest** is a low-latency, multi-tier interactive game show hardware and software ecosystem. It bridges physical wireless buzzer buttons to an operator host application and an external spectator projector screen with sub-5ms round-trip latency.

The system is organized into three distinct tiers:
1. **Wireless Controller Tier (Peripherals)**: Battery-powered ESP32-C3 SuperMini remotes equipped with arcade buttons, addressable WS2812B RGB LED rings, and RTC deep sleep power management.
2. **Hardware Gateway Tier (Receiver Hub)**: An ESP32-WROOM-32 microcontroller operating in Wi-Fi Station mode on locked Channel 1 (`DE:AD:BE:EF:32:01`). It bridges peer-to-peer **ESP-NOW** radio packets to the host via **USB Serial** (115200 Baud) or **Bluetooth Low Energy (BLE)** using the Nordic UART Service (NUS).
3. **Host Application & Presentation Tier**: A cross-platform **Tauri v2** application (Rust backend + React 19 frontend) that handles game state machines, scoring, audio synthesis, multi-window projector mirroring, and OS hotkey macro injection.

```mermaid
flowchart TD
    subgraph Presentation ["Host Presentation Layer (Tauri v2 + React 19)"]
        AdminConsole["Host Control Center (iPad / Mac)"]
        ProjectorWindow["Spectator Projector Display (AirPlay / HDMI)"]
        SoundEngine["Web Audio Polyphonic Synthesizer"]
    end

    subgraph HostBackend ["Host Backend Layer (Rust / Tokio / Btleplug)"]
        SerialDriver["SerialPort Driver (115200 Baud 8N1)"]
        BleDriver["CoreBluetooth NUS BLE Driver"]
        MacroEngine["Enigo Keystroke Macro Injector"]
        StateDispatcher["Event Dispatcher & IPC Bridge"]
    end

    subgraph ReceiverHub ["Hardware Routing Gateway (ESP32-WROOM-32)"]
        BleNusServer["BLE GATT NUS Server"]
        UsbUartBridge["CP2102/CH340 USB-UART"]
        NvsRegistry["NVS Device Registry (Preferences.h)"]
        EspNowRouter["ESP-NOW Radio Engine (Channel 1)"]
    end

    subgraph WirelessControllers ["Wireless Button Boxes (ESP32-C3 SuperMini)"]
        Box1["Button Box #1\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
        Box2["Button Box #2\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
        BoxN["Button Box #N\nGPIO 3 (In) + GPIO 4 (WS2812 32-LED)"]
    end

    AdminConsole <-->|IPC Events / State Sync| StateDispatcher
    ProjectorWindow <-->|Local Web Broadcast / Multi-Window| StateDispatcher
    SoundEngine <-->|Trigger Audio Events| AdminConsole

    StateDispatcher <-->|Read / Write Thread| SerialDriver
    StateDispatcher <-->|Tokio Stream Task| BleDriver
    StateDispatcher -->|OS Accessibility Keystrokes| MacroEngine

    SerialDriver <-->|USB Serial Cable (macOS)| UsbUartBridge
    BleDriver <-->|BLE 2.4 GHz NUS (iPadOS/macOS)| BleNusServer

    UsbUartBridge <--> EspNowRouter
    BleNusServer <--> EspNowRouter
    EspNowRouter <--> NvsRegistry

    EspNowRouter <-->|ESP-NOW Radio <5ms| Box1
    EspNowRouter <-->|ESP-NOW Radio <5ms| Box2
    EspNowRouter <-->|ESP-NOW Radio <5ms| BoxN
```

---

## 2. Event Flow & Sequence Diagrams

### 2.1. Physical Button Press to UI & Projector Render

When a player hits an arcade button, the signal transitions from hardware interrupt to network packet, host dispatcher, sound synthesizer, and synchronized multi-window render within milliseconds:

```mermaid
sequenceDiagram
    autonumber
    actor Player
    participant Box as Button Box (ESP32-C3)
    participant Hub as Receiver Hub (ESP32)
    participant Rust as Tauri Rust Backend
    participant React as React Host Console
    participant Projector as Projector View
    participant Audio as Web Audio Engine

    Player->>Box: Presses Arcade Button (GPIO 3 LOW)
    Box->>Box: FastLED flash yellow (STATE_PRESSED)
    Box->>Hub: ESP-NOW button_box_packet_t (box_id: 1, status: 1)
    Hub->>Hub: Check NVS lock status & register MAC
    Hub->>Rust: Serial/BLE line "BOX_ID:1:STATUS:PRESSED\n"
    Rust->>Rust: handle_serial_line() parses packet
    Rust->>React: emit("button-event", { box_id: 1, status: "PRESSED" })
    
    rect rgb(20, 30, 50)
        Note over React,Projector: State Machine & Multi-Window Processing
        React->>React: Mode FSM Evaluates Trigger (FirstWin / Quiz Buzz)
        React->>Audio: soundEngine.playSfx(SoundEffectType.Buzzer)
        React->>Rust: send_serial_cmd("LOCK_OTHERS:1\n")
        Rust->>Hub: Writes command over Serial/BLE
        Hub->>Box: ESP-NOW receiver_packet_t (cmd: 2 [LOCK], box_id: 2..N)
        React->>Projector: Broadcast state update (winnerId: 1, timers)
        Projector->>Projector: Renders winner banner & triggers CSS animations
    end
```

### 2.2. Host Command & Visual Feedback Flow

```mermaid
sequenceDiagram
    autonumber
    actor Host as Game Master (Host)
    participant React as React Host Console
    participant Rust as Tauri Rust Backend
    participant Hub as Receiver Hub (ESP32)
    participant Box as Button Box (ESP32-C3)

    Host->>React: Selects "Color Match" & clicks "Start Round"
    React->>React: Assigns random palette colors across active boxes
    React->>Rust: send_serial_cmd("SET_COLOR:1:255,0,0\n")
    Rust->>Hub: Serial/BLE "SET_COLOR:1:255,0,0\n"
    Hub->>Hub: Updates NVS memory cache (r_1, g_1, b_1)
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 3 [UNLOCK], r: 255, g: 0, b: 0, assigned_id: 1, anim_mode: 0)
    Box->>Box: FastLED updates frame buffer -> Red Breathing Glow
    React->>Rust: send_serial_cmd("UNLOCK_ALL\n")
    Rust->>Hub: Serial/BLE "UNLOCK_ALL\n"
    Hub->>Box: ESP-NOW receiver_packet_t (cmd: 3 [UNLOCK])
    Box->>Box: isLocked = false -> Breathing LED animation
```

---

## 3. Subsystem Architecture

### 3.1. Firmware Architecture (`firmware-receiver` & `firmware-button-box`)

#### A. Button Box Firmware (`firmware-button-box`, FW v2.0)
* **Modular 4-Unit Firmware Layout (`firmware-button-box/src/` + `include/main.h`)**:
  * `main.cpp`: Owns `RTC_DATA_ATTR` persistent state (`isLocked`, `ledR/G/B`, `boxId`, `animMode`, `ledBrightness`, `animParam`, `sleepTimeoutMin`, `packetSeq`), captures `esp_sleep_get_wakeup_cause()` before any boot delay (skipping `delay(500)` on `ESP_SLEEP_WAKEUP_GPIO`), releases `LED_PIN` hold via `gpio_hold_dis()`, seeds the leading-edge FSM on GPIO wake/held boot, calls `confirmOtaBootValid()`, configures the **Task Watchdog** (`WDT_TIMEOUT_MS = 10000 ms`, `.idle_core_mask = 0`, `.trigger_panic = true` on ESP-Arduino >= 3.0), runs `pollButtonFsm()` and `loop()`, and executes `goToSleep()`.
  * `espnow_link.{h,cpp}`: Locks `WIFI_STA` to Channel 1 with `esp_wifi_set_ps(WIFI_PS_NONE)`, pairs with `DE:AD:BE:EF:32:01`, validates source MAC (`memcmp(src_mac, receiverMac, 6) == 0`) and `len >= 6` (legacy coexistence, zero-padded to 12-byte `receiver_packet_t`) in `onDataRecv`, decouples `onDataRecv`/`onDataSent` via FreeRTOS queues (`espNowRxQueue`, `espNowTxAckQueue`, depth `8`), and implements `processEspNowEvents()` for opcodes `1..9`, `PKT_FLAG_PING_ECHO`, and `PKT_FLAG_SUPPRESS_FLASH`.
  * `led_engine.{h,cpp}`: Drives `GPIO 4` (`NUM_LEDS = 32` WS2812 `GRB` arranged as `4 × 8`) with `FastLED.setMaxPowerInVoltsAndMilliamps(5, 500)` and a non-blocking `~60 FPS` (`16 ms`) pacer across **11 `ButtonAnimMode` shaders (`0..10`)**, 5 transient `LedState` flashes (`STATE_PRESSED`, `STATE_SUCCEEDED` `350 ms`, `STATE_FAILED` `700 ms`, `STATE_LOCKED` `500 ms`, `STATE_CUSTOM_FLASH`), a subtle cardinal dim-red offline pulse on LEDs `{0, 8, 16, 24}` every `2000 ms` when `!connectionEstablished` (unless blacked out), and OTA hold/upload progress shaders.
  * `ota_mode.{h,cpp}`: On-demand **SoftAP Wireless OTA** (`QuestHub-Box-<boxId>` or `QuestHub-Box-<MAC4><MAC5>`, Channel 6, `192.168.4.1`, `WebServer` on port `80` with `GET /`, `POST /update`, `POST /reboot`) entered via `CMD_ENTER_OTA` (`9`) or holding the button `10 s` while offline (`!connectionEstablished`), `confirmOtaBootValid()` (`esp_ota_mark_app_valid_cancel_rollback()`), `5 min` idle reboot, and `3 s` button-hold exit.
* **Partition Table (`platformio.ini`)**: Uses `board_build.partitions = min_spiffs.csv` for dual `1.9 MB` OTA partitions (requires a one-time USB flash when upgrading from single-app partition layouts).
* **Pin Mapping, Leading-Edge Input FSM & Deep Sleep**:
  * `BUTTON_PIN`: `GPIO 3` (Active `LOW`, `INPUT_PULLUP`, RTC wake-capable).
  * `LED_PIN`: `GPIO 4` (WS2812 `GRB`, `32` LEDs in `4 × 8` ring; `gpio_hold_en` during deep sleep, `gpio_hold_dis` on wake).
  * **Leading-Edge Input FSM**: Triggers `BTN_STATUS_PRESSED` / `BTN_STATUS_LOCKED_ATTEMPT` immediately on the falling edge (`< 1 ms` latency) gated by `BOUNCE_LOCKOUT_MS = 50 ms` and `RAPID_TAP_COOLDOWN_MS = 150 ms`; emits `BTN_STATUS_LONG_PRESS` (`4`) at `1000 ms` hold and `BTN_STATUS_RELEASED` (`3`) after `RELEASE_STABLE_MS = 30 ms` stable `HIGH`.
  * **Deep Sleep & `PKT_FLAG_PING_ECHO` Fix**: `PKT_FLAG_PING_ECHO` (`0x01`) on periodic `5000 ms` Hub `ANNOUNCE` echoes no longer resets `lastActivityTime` unless configuration changed, allowing boxes to sleep reliably after `sleepTimeoutMin` minutes (default `10 min`, `0` = disabled) or on `CMD_SLEEP`. Before sleeping, `goToSleep()` waits up to `2000 ms` for `30 ms` continuous `HIGH` on `GPIO 3` (aborting if stuck `LOW` to prevent bootloops).

#### B. Receiver Hub Firmware (`firmware-receiver`, Hub v2)
* **Modular 5-Unit Firmware Layout (`firmware-receiver/src/` + `include/main.h`)**:
  * `main.cpp`: Hardware startup (`Serial.begin(115200)`, Wi-Fi/ESP-NOW init, BLE NUS init, NVS load) and single-threaded Core 1 `loop()` orchestration (`dequeueEspNowPacket`, `dequeueBleCommand`, `handleSerialInput`, `drainBleTxQueue`, and `3000 ms` heartbeat).
  * `espnow_transport.{h,cpp}`: Wi-Fi Station mode locked to Channel 1 with custom MAC `DE:AD:BE:EF:32:01`, `esp_now_add_peer` / `esp_now_del_peer` lifecycle, ISR-safe `onDataRecv` accepting `len >= 2` (6-byte v2 `button_box_packet_t` and legacy 2-byte v1 coexistence) into `espNowRxQueue` (FreeRTOS queue, depth `32`), and `sendPacketToBox()` transmitting 12-byte `receiver_packet_t` (`CMD_SET_COLOR=1`..`CMD_ENTER_OTA=9`).
  * `ble_nus.{h,cpp}`: BLE GATT Server advertising as `QuestHub-Receiver` with `BLEDevice::setMTU(247)`, newline-delimited RX chunk reassembly (`bleAccumBuf[128]`) into `bleRxQueue` (depth `16`), non-blocking `bleTxQueue` (depth `48`, `160`-byte lines) paced at `>= 4 ms` per notification chunk (`peerMtu - 3`), and `500 ms` post-disconnect re-advertising.
  * `device_registry.{h,cpp}`: NVS `Preferences` registry (`receiver-hub` namespace) for up to `MAX_DEVICES = 10` boxes (`act_<id>`, `mac_<id>`, `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>`), strict `1..10` ID allocation (`INVALID_BOX_ID = 0xFF` when full), separation of persistent `standby_r/g/b/anim` from transient live `r/g/b/anim_mode` overrides, `100 ms` (`EVENT_DEDUP_WINDOW_MS`) `seq` deduplication for v2 packets (`fw_major >= 2`), `PKT_FLAG_PING_ECHO` on `ANNOUNCE` echoes, telemetry forwarding (`BOX_ID:<id>:FW:<maj>.<min>`, `BOX_ID:<id>:EVENT:RELEASED`, `BOX_ID:<id>:EVENT:LONG_PRESS`), and **Hard Red Lock** (`CMD_LOCK` `(255,0,0)`) vs **Custom-RGB Lock** (`CMD_LOCK` with custom RGB/animation).
  * `serial_protocol.{h,cpp}`: Bounded `128`-byte USB UART line parser (`serialAccumBuf`), strict `parseValidBoxId` (`1..10`) validation across all box commands (including `LOCK_OTHERS`), and unified ASCII command dispatcher shared by USB Serial and BLE NUS (including `SLEEP:<id>`, `SLEEP_ALL`, `SET_SLEEP_TIMEOUT`, `ENTER_OTA:<id>`, `SET_BRIGHTNESS`, `SET_PARAM`, `SET_PARAM_ALL`, and `FLASH`).

---

### 3.2. Host Rust Backend & iPadOS Scene Layer (`host-app/src-tauri`)

The native Rust layer (`tauri 2`, bundle ID `com.levshitsvv.quest-hub`) and Swift/Objective-C++ iOS bridge provide asynchronous hardware I/O, multi-display presentation, and OS integration:

| Module | Implementation | Description |
| :--- | :--- | :--- |
| [`serial.rs`](../../host-app/src-tauri/src/serial.rs) | `serialport 4.10` | Manages USB serial connections at 115200 Baud on desktop, central `handle_serial_line` parsing (`serial-rx`, `button-event`), hotkey storage (`set_hotkey`, `update_hotkey_map`), and `set_macros_enabled` (`Arc<AtomicBool>` gating OS keystrokes strictly to `OperatingMode.Simple`). |
| [`ble.rs`](../../host-app/src-tauri/src/ble.rs) | `btleplug 0.13` | Cross-platform CoreBluetooth BLE NUS client on iPadOS and macOS. Subscribes to TX CCCD before opening the notification stream, isolates sessions via per-connection `stop_flag`, caps RX line buffering at `8192` bytes, and chunks outgoing RX writes into `180`-byte slices (`BLE_WRITE_CHUNK_BYTES`). |
| [`macros.rs`](../../host-app/src-tauri/src/macros.rs) | `enigo 0.6` | Translates hardware button presses into OS keystrokes/hotkeys (`Cmd+Space`, `F5`, `1`–`9`, `0`) when `macros_enabled` is active. Validates macOS Accessibility trust via `AXIsProcessTrusted()`. |
| [`lib.rs`](../../host-app/src-tauri/src/lib.rs) | Tauri v2 + `rfd 0.17` | Configures the desktop `"main"` operator window (hidden to tray on close) and secondary `"projector"` `WebviewWindow` (`open_projector_window`, cleanly closed/unmounted on window close), native file dialogs, and C FFI hooks into the iPadOS external display manager. |
| [`gen/apple/Sources/quest-hub/`](../../host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift) | SwiftUI + `UIWindowScene` + `WKWebView` | Dedicated iPadOS external display scene pipeline (`Info.plist` `UIApplicationSceneManifest` with `UIApplicationSupportsMultipleScenes = true`, `main.mm` `AppDelegate` scene routing to `TaoSceneDelegate` vs `ExternalDisplaySceneDelegate`, `ExternalDisplayView` + `ProjectorWebViewRepresentable` + `NonInteractiveExternalWindow` with `overscanCompensation = .none`, and `@MainActor @Observable ExternalDisplayManager` publishing `isExternalDisplayConnected`, `externalScreenBounds`, and `external_display_changed` DOM events). Strictly isolated to external USB-C/Thunderbolt/HDMI and AirPlay scenes with no single-screen modal fallback on the iPad display. |

---

### 3.3. React 19 Frontend & State Management (`host-app/src`)

Built with **React 19** (`^19.3.0`), **Vite 8** (`^8.3.0`), and **Tailwind CSS v4** (`^4.3.3`), the frontend splits operator and spectator runtimes at the root entrypoint:
* **Dual Entrypoint Split (`App.tsx`)**:
  * Lazy-routes `?view=projector` to [`ProjectorApp.tsx`](../../host-app/src/components/App/ProjectorApp.tsx) (mounting `SettingsProvider`, `useI18n`, `useTheme`, and `useProjectorReceiver`, applying a single root `html` `fontSize` zoom scale across presets `Fit 1.0x`, `Normal 1.5x`, `Fill 2.0x`) and the primary host console to [`OperatorApp.tsx`](../../host-app/src/components/App/OperatorApp.tsx) (composing split state/action contexts `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, `GameSessionProvider`, `SettingsProvider`, and `ShellUiProvider`, with `ProjectorSyncBridge` and lazy `ModalHost`).
* **Contexts, Hooks & UI Layer**:
  * `contexts/ThemeContext.tsx` & `index.css`: Supports two-state **Dark ↔ Light** theming (`ThemeMode.Dark` default) via Tailwind v4 `@custom-variant dark` (`.dark` / `[data-theme="dark"]` dark tokens vs `:root` light frosted-glass tokens), initialized synchronously via CSP-safe `applyInitialTheme()` in `main.tsx`, persisted in `StorageKey.Theme` (`"quest_hub_theme"`), toggled from `IpadToolbar.tsx`, and synced to `ProjectorApp.tsx` via `ProjectorSyncPayload.theme`.
  * `useButtonBox` (`hooks/useButtonBox.ts` + `hooks/devices/{useDeviceRegistry,deviceRegistryHelpers,useHotkeys,useStandbyLighting,useProbe}.ts`) & `DevicesContext`: Maintains reactive registry of connected boxes (`1..10`), lock/animation states, online telemetry, hotkey persistence (`set_hotkey`), custom box name persistence, and `LIST_DEVICES` / `CONFIG_BOX` synchronization.
  * `useSerialConnection` & `ConnectionContext`: Manages dual-mode USB Serial / BLE state, connection lifecycle, and baud rate handshakes.
  * `useTeamManager` (`hooks/useTeamManager.ts` + `hooks/teams/{teamReducers,stageScoringReducers,useRosterTemplates,useSessionTeams,useBoxAssignments,useTurnQueue,useStageScoring}.ts`) & `TeamsContext`: Controls 4 assignment models (`DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, `SOLO_INDIVIDUAL`), roster presets, `ScoringMode.Raw` vs `ScoringMode.GrandPrixTiers` (`100 / 60 / 30 / 10`), and stage turn recording/finalization.
  * `hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`: Synchronizes the secondary desktop window or iPadOS external display `WKWebView` via Tauri IPC, `BroadcastChannel`, `localStorage`, and iOS `WKScriptMessageHandler` (`projectorSync`), transmitting versioned `GameStateSync` (`v: 2`) slimmed payloads such as `GuessPictureSyncState` (current picture metadata and stage anchor timestamps rather than full base64 set libraries).
  * `i18n/` (`i18n/index.ts`, `i18n/{en,ru}/{common,settings,teams,modes,projector,trivia}.ts`, `contexts/I18nContext.tsx`, `hooks/useI18n.ts` barrel): Enforces complete localization parity between English and Russian.
  * `modes/registry.ts` (`MODE_REGISTRY`) & `components/ui/{primitives,composite,layout}/`: Lazy-loads per-mode `Admin`/`Presenter` pairs so `ProjectorApp` never bundles operator admin controls, atop a consolidated UI primitive/composite/layout system (`components/ui/index.ts`).
* **Modular Audio Synthesis Engine (`services/soundEngine.ts` + `services/sound/packs/*`)**:
  * Real-time procedural Web Audio synthesis (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`) split across `soundEngine.ts` and four synth pack modules (`tvQuiz.ts`, `classicArcade.ts`, `minimalDigital.ts`, `cartoonFun.ts`).
  * **8 `SoundEffectType` cues** (`Buzzer`, `Correct`, `Incorrect`, `FalseStart`, `RoundStart`, `RoundWin`, `TimerTick`, `Explosion` — 32 synthesized cues across the 4 procedural packs), `SoundPackId.Custom` user audio uploads backed by IndexedDB, and the Simon pentatonic pitch generator (`playSimonTone`).
