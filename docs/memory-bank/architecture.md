# System Architecture — Quest Hub

**Docs:** [01 Architecture](../en/01_architecture.md) · [03 Serial Protocol](../en/03_serial_protocol.md)

## 1. End-to-End Button Press & LED Feedback Flow

```mermaid
sequenceDiagram
    participant Box as ESP32-C3 Box
    participant Hub as ESP32 Receiver Hub
    participant Rust as Tauri Rust (serial.rs / ble.rs)
    participant UI as React Operator UI (Hooks & Mode FSM)
    participant Proj as Projector View (Mac Window / iPad Screen)

    Box->>Hub: ESP-NOW Ch.1 (6B button_box_packet_t: box_id, status=1, seq, fw, flags)
    Hub->>Box: ESP-NOW Ch.1 (12B receiver_packet_t ACK/config + flags)
    Hub->>Rust: ASCII line "BOX_ID:<id>:STATUS:PRESSED\n" (USB 115200 or BLE NUS TX)
    Rust->>Rust: handle_serial_line() (+ enigo macro if configured on desktop)
    Rust->>UI: Tauri emit("button-event", { box_id, status }) & emit("serial-rx", line)
    UI->>UI: useButtonBox -> buzz-to-assign check -> box state + Mode hook FSM
    UI->>UI: soundEngine.playSfx(...)
    UI->>Proj: useProjectorBroadcaster / useProjectorReceiver (BroadcastChannel + WKScriptMessageHandler STATE_SYNC)
    UI->>Rust: serialReceiver -> invoke("send_serial_cmd" | "send_ble_cmd")
    Rust->>Hub: ASCII cmd (e.g. "LOCK_OTHERS:<id>\n" or "HIGHLIGHT_WINNER:<id>:0,255,0\n")
    Hub->>Box: ESP-NOW Ch.1 (12B receiver_packet_t: cmd=1..9, r,g,b, id, anim, brt, param)
```

### Step-by-Step Pipeline
1. **Physical Input (`firmware-button-box/src/main.cpp`, `firmware-button-box/src/espnow_link.cpp`)**: Instant leading-edge trigger on `BUTTON_PIN` (`GPIO 3`, active-LOW, `50 ms` bounce lockout / `150 ms` rapid-tap cooldown or `ESP_SLEEP_WAKEUP_GPIO` wake) sets `STATE_PRESSED` (or `STATE_LOCKED`) and transmits `6`-byte `button_box_packet_t` over ESP-NOW Channel 1 to hardcoded MAC `DE:AD:BE:EF:32:01`.
2. **Hub Bridging (`firmware-receiver/src/`)**: `espnow_transport.cpp` (`onDataRecv`) registers/matches the sender MAC via `device_registry.cpp` (`registerDevice`), emits `BOX_ID:<id>:STATUS:PRESSED` via `ble_nus.cpp` (`broadcastPrintf`) to both `Serial` and BLE NUS TX (`6e400003-...`), and immediately echoes `sendConfigToBox` back to the box so `expectingResponse` resolves to `STATE_SUCCEEDED` (green flash).
3. **Native Ingestion (`host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/ble.rs`)**: Dedicated OS reader thread (`BufReader::read_line`) or Tokio BLE notification task splits on `\n`, emits raw `serial-rx`, and calls `handle_serial_line`. On `BOX_ID:<id>:STATUS:PRESSED`, Rust emits `button-event` (`{ box_id, status }`) and—on macOS/desktop when `macros_enabled` and `AXIsProcessTrusted()` are true—triggers `macros::trigger_macro`.
4. **React State & Mode FSM (`host-app/src/hooks/useButtonBox.ts`, `host-app/src/contexts/`, `host-app/src/modes/`)**:
   - `DevicesProvider` / `useButtonBox` intercepts the press first if the physical press interceptor (`TeamsContext` → `handleBoxPressedForAssignment` for Buzz-to-Assign) consumes it; otherwise updates `boxes[]` (`lastEvent`, `isLocked`, `lastSeen`).
   - The active mode hook (e.g., `useFirstWinMode` in `host-app/src/modes/firstWin/index.ts`), mounted lazily by `RoundControlCenter` via `MODE_REGISTRY`, also subscribes to `serialReceiver.onButtonEvent` (`useButtonEvent`), advances its FSM, triggers `soundEngine.playSfx(...)` (`host-app/src/services/soundEngine.ts`), and pushes `GameStateSync` (`v: 2`) into `GameSessionContext` (`GameStateStore` + `useModeBridge`).
   - Hardware-free Test Mode (`emulateClick` in `DevicesContext` / `useButtonBox.ts`) invokes `emulate_button_press` in Rust so emulated clicks traverse the exact same `handle_serial_line` → `button-event` pipeline, with a pure-JS fallback `catch` block if Tauri IPC is absent.
5. **Downstream Hardware Sync (`host-app/src/services/serialReceiver.ts`)**: Mode hooks and `useButtonBox` call `serialReceiver` methods (`lockOthers`, `highlightWinner`, `soloActive`, `configBoxHex`, `pauseAll`, `probeBox`), invoking `send_serial_cmd` or `send_ble_cmd` → `serial_protocol.cpp` (`processCommand`) on the hub → `sendConfigToBox` over ESP-NOW.

## 2. Dual-Screen Architecture: macOS vs iPadOS

Both operator and spectator views share one bundle with split lazy entrypoints (`host-app/src/App.tsx` checks `isProjectorView()` for `?view=projector` to mount `<OperatorApp />` vs `<ProjectorApp />`).

| Aspect | macOS / Desktop | iPadOS (`target_os = "ios"`) |
| :--- | :--- | :--- |
| **Window Creation** | `open_projector_window` in `host-app/src-tauri/src/lib.rs` opens/shows a second `tauri::WebviewWindow` labeled `"projector"` (`1024×768`) at `index.html?view=projector`. | `open_projector_window` calls C FFI `open_ios_projector_view` in `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift` alongside `ExternalDisplaySceneDelegate.swift` and `ExternalDisplayView.swift` *(note: there is no `AirPlayManager.swift`; `ExternalDisplayManager` owns USB-C, HDMI, and AirPlay external displays)*. |
| **Screen Placement** | Standard OS window draggable to an external monitor/projector; closing hides it (`window.label() == "main"` triggers `app.exit(0)`). | Attaches a dedicated external `UIWindowScene` / `UIWindow` + `WKWebView` (`!= UIScreen.main`); strictly never presents `ExternalDisplayView` on the built-in iPad screen. |
| **Display Hot-Plug** | Handled by macOS window manager; `has_external_display` returns `true`. | `UIScreen.didConnectNotification` / `didDisconnectNotification` re-attaches the WebKit bridge (`attachBridgeToMainWebViewWithRetry()`) / external window and dispatches DOM `CustomEvent('external_display_changed', { detail: { connected } })` on `DispatchQueue.main` to the main `WKWebView`. |
| **State Sync (`hooks/projector/`)** | `BroadcastChannel("quest-hub-sync")` (`STATE_SYNC` / `REQUEST_SYNC`, `GameStateSync` `v: 2`, throttled `<= 10 Hz` in `useProjectorBroadcaster`). | Dual-path: `BroadcastChannel` plus WebKit script handlers `projectorSync` & `requestProjectorSync` (`WeakScriptMessageHandler` in Swift → base64 `evaluateJavaScript` → `window.postMessage({ type: 'STATE_SYNC', state }, '*')`), cached in `lastStateJson` and `window.__PROJECTOR_LAST_STATE__`. |

## 3. Persistence Layers

| Tier & Store | Namespace / Database | Keys & Contents | Owner |
| :--- | :--- | :--- | :--- |
| **Button Box RTC Slow SRAM** | `RTC_DATA_ATTR` globals | `isLocked`, `ledR/G/B`, `boxId`, `animMode`, `ledBrightness`, `animParam`, `sleepTimeoutMin`, `packetSeq` — survive `esp_deep_sleep_start()` across GPIO wakeups; reset on power loss. | `firmware-button-box/src/main.cpp` |
| **Receiver Hub Flash NVS** | `Preferences` `"receiver-hub"` | Per `box_id` (`1..10`): `act_<id>`, `mac_<id>` (6B), `r_<id>`, `g_<id>`, `b_<id>`, `lock_<id>`, `anim_<id>`, `brt_<id>`. Cleared via `UNREGISTER:<id>` or `RESET_ALL`. | `firmware-receiver/src/device_registry.cpp` |
| **Rust In-Memory State** | `AppState` & `BleState` | `port` (`Mutex<Option<Box<dyn SerialPort>>>`), `hotkeys` (`Mutex<HashMap<u8, String>>` — ephemeral per app launch), `macros_enabled` (`Mutex<bool>`), `BleSession` (`tokio::sync::Mutex`). | `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/ble.rs` |
| **Browser `localStorage`** | `quest_hub_*` (`StorageKey`) | `quest_hub_lang`, `quest_hub_theme`, `quest_hub_connection_mode`, `quest_hub_test_mode`, `quest_hub_selected_palette`, `quest_hub_selected_animation`, `quest_hub_box_custom_names`, `quest_hub_projector_zoom`, `quest_hub_projector_title`, `quest_hub_projector_bg`, `quest_hub_projector_show_header`, `quest_hub_projector_show_footer`, `quest_hub_projector_columns`, `quest_hub_auto_advance_turns`, `quest_hub_roster_templates_v2`, `quest_hub_active_template_id_v2`, `quest_hub_session_teams_v2`, `quest_hub_box_assignments_v2`, `quest_hub_game_format_v2`, `quest_hub_scoring_mode_v2`, `quest_hub_guess_movies_v2`, `quest_hub_movie_lists_v1`, `quest_hub_guess_picture_sets_v1`, `quest_hub_sound_preset`, `quest_hub_sound_master_volume`, `quest_hub_sound_is_muted`, `quest_hub_custom_sound_files`, `quest_hub_quiz_programs_v1`, `quest_hub_quiz_active_program_v1`, `quest_hub_quiz_active_input_mode_v1`, `quest_hub_quiz_operator_muted_v1`. | `host-app/src/contexts/`, hooks & services |
| **Browser `IndexedDB`** | `quest_hub_picture_db` (`picture_store`), `quest_hub_sound_db` (`custom_sound_store`), `quest_hub_quiz_db` (`programs`, `meta`, `media_blobs`) | Optimized WebP/JPEG picture sets (`GuessPicture`), per-`SoundEffectType` custom audio data URIs, and `QuizProgram` definitions + browser-fallback media blobs. | `host-app/src/services/pictureStorage.ts`, `host-app/src/services/customSoundStorage.ts`, `host-app/src/services/quizStorage.ts` |
| **Native `$APP_DATA` & `qhmedia://`** | `$APP_DATA/quiz-media/<programId>/<assetId>.<ext>` | Local Quiz images/audio/video imported via `rfd` or `<= 1 MiB` IPC chunks and exported/imported via `.qhquiz` ZIP archives (`zip = "2"`, `QuizBundlePicker.swift`); served with HTTP `206` Range via Rust `protocol.rs` (main WebView) and Swift `QuizMediaSchemeHandler.swift` (external `WKWebView`). | `host-app/src-tauri/src/quiz_media/mod.rs`, `host-app/src-tauri/src/quiz_media/protocol.rs`, `host-app/src-tauri/src/quiz_media/bundle.rs`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizMediaSchemeHandler.swift`, `host-app/src-tauri/gen/apple/Sources/quest-hub/QuizBundlePicker.swift` |

_Last curated: 2026-11-29 (Mode 11 Quiz persistence & qhmedia:// dual-WebView media)_
