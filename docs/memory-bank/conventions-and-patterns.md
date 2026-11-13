# Conventions & Proven Code Patterns

**Rule References:** `.agents/rules/code-standards.md` · `.agents/rules/ui-design-guidelines.md` · `.agents/rules/modular-architecture-and-file-size.md`

## 1. Strict TypeScript Enums & Constants Registry (Zero Magic Strings)

All mode indices, FSM statuses, phases, assignment models, scoring systems, sound events/packs, LED animations, projector zoom presets, storage keys, modal/tab IDs, sync message types, Tauri event names, and app views live in `host-app/src/types/enums.ts` (re-exported via `host-app/src/modes/types.ts`):
- Always branch and pass props using `OperatingMode`, `RoundStatus`, `BoxEventStatus`, `ButtonAssignmentMode`, `GameFormat`, `ScoringMode`, `SoundEffectType`, `SoundPackId`, `ButtonAnimationMode`, `ProjectorZoomPreset`, `StorageKey`, `ModalId`, `ManagerTabId`, `TeamManagerTabId`, `DeviceFlashType`, `ConfirmVariant`, `SyncMessageType`, `TauriEventName`, `AppView` — never raw string/number literals.
- App-wide constants (`SYNC_CHANNEL_NAME`, `PALETTE_OFF_ID`, `DEFAULT_PALETTE_ID`, `PROJECTOR_VIEW_QUERY`) live in `host-app/src/constants/index.ts` (re-exported via `host-app/src/lib/constants.ts`); view routing helper `isProjectorView()` / `getAppView()` lives in `host-app/src/lib/appView.ts`.
- Keep enum string values aligned with firmware ASCII tokens where they cross the wire (e.g., `BoxEventStatus.Pressed = "PRESSED"`, `ButtonAnimationMode.Breathing = "BREATHING"`).

## 2. Bilingual Localization (`useI18n` & `t()`)

- Every user-visible string in `host-app/src/` must come from `t("key")` returned by `useI18n` (`host-app/src/hooks/useI18n.ts`).
- `translations.en` and `translations.ru` must contain identical keys (enforced by `host-app/src/test/useI18n.test.ts`); `TranslateFn` is strictly typed as `(key: TranslationKey) => string` and falls back `translations[language][key] || translations.en[key] || key`.
- Cross-window sync: `useI18n` persists via `usePersistentState(StorageKey.Lang, ..., { sync: true })` (`host-app/src/hooks/infra/usePersistentState.ts`), and `useProjectorSync` (`host-app/src/hooks/useProjectorSync.ts`) explicitly mirrors `language` into the projector webview.

## 3. Game Mode Module Contract (Headless Hook ↔ Admin Controls ↔ Presenter View)

Each game mode separates state/hardware effects from operator and spectator rendering:
1. **Metadata (`host-app/src/modes/config.ts`)**: Entry in `MODE_METADATA_CONFIG` declaring `nameKey`, `descKey`, `supportsTeamMode`, `supportsSoloMode`, `defaultFormat`, and `assignmentStrategy` (`DedicatedPerTeam`, `SharedTeamRotation`, `SoloIndividual`, or `DirectEmulation`). Labels always resolve through `getButtonDisplayLabel(...)`.
2. **Headless Hook (`host-app/src/modes/<mode>/index.ts`)**: Custom hook `use<Mode>Mode({ boxes, ... })` (e.g., `useFirstWinMode` in `host-app/src/modes/firstWin/index.ts`) that:
   - Keeps `boxesRef.current = boxes` in a `useEffect` so event callbacks never read stale closures.
   - Subscribes to `serialReceiver.onButtonEvent` inside `useEffect` and cleans up the `UnlistenFn` on unmount.
   - Drives hardware LEDs/locks via `serialReceiver` (`unlockAll`, `lockOthers`, `setHexColor`, `soloActive`, `highlightWinner`) and audio via `soundEngine.playSfx(SoundEffectType.*)`.
3. **Admin Controls (`host-app/src/components/modes/<mode>/admin-controls.tsx`)**: Instantiates `use<Mode>Mode`, pushes projector-relevant fields upward via `onGameStateChange(partialSync)` (`GameStateSync`), reports active-round status via `onRoundActiveChange(bool)` (which gates mode-switching confirmation in `ModeSelector.tsx`), and renders operator buttons.
4. **Presenter View (`host-app/src/components/modes/<mode>/presenter-view.tsx`)**: Purely presentational spectator view rendered inside `ProjectorView.tsx` from synced `GameStateSync` props — never invokes `serialReceiver` or mutates hardware state.

## 4. Tauri IPC Commands, Argument Casing & Events

- **Argument casing**: Rust `#[tauri::command]` parameters use `snake_case` (e.g., `port_name: String`, `device_id: String`, `box_id: u8` in `host-app/src-tauri/src/serial.rs` and `host-app/src-tauri/src/ble.rs`), which Tauri v2 automatically maps from camelCase JS objects (`invoke("connect_serial_port", { portName })`, `invoke("emulate_button_press", { boxId })` in `host-app/src/services/serialReceiver.ts`).
- **Dual `invoke_handler!` registration**: `host-app/src-tauri/src/lib.rs` has two separate `tauri::Builder` blocks (`#[cfg(target_os = "ios")]` and `#[cfg(not(target_os = "ios"))]`). Every new `#[tauri::command]` **must** be listed in both `tauri::generate_handler![...]` invocations, with iOS-incompatible commands (`serialport`, `enigo`, `rfd`) stubbed behind `#[cfg(target_os = "ios")]`.
- **Event bus**: Backend-to-frontend streaming uses three `TauriEventName` enum values (`host-app/src/types/enums.ts`) subscribed in `SerialReceiverService` (`host-app/src/services/serialReceiver.ts`):
  - `TauriEventName.ButtonEvent` (`"button-event"`) → `ButtonEventPayload { box_id: number, status: string }`
  - `TauriEventName.SerialRx` (`"serial-rx"`) → `string` (every trimmed ASCII line from Serial or BLE NUS)
  - `TauriEventName.SerialDisconnected` (`"serial-disconnected"`) → `()` (emitted on UART read error or BLE stream termination)

## 5. Transport-Agnostic ASCII Line Framing

- Both USB Serial (`115200` 8N1) and BLE NUS (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`) carry identical `\n`-terminated ASCII lines.
- Outgoing writes in `send_serial_cmd` (`serial.rs`) and `send_ble_cmd` (`ble.rs`) ensure trailing `\n` before writing; frontend callers always go through `serialReceiver` (`host-app/src/services/serialReceiver.ts`), which routes to `send_ble_cmd` or `send_serial_cmd` based on `connectionMode`.
- Incoming bytes are buffered until `\n`, trimmed of `\r\n`, and routed into the shared `serial::handle_serial_line` parser.

## 6. Firmware Packed Structs & ESP-Arduino v2/v3 Compatibility

- Binary ESP-NOW structs `button_box_packet_t` (2 bytes) and `receiver_packet_t` (6 bytes) use `typedef struct __attribute__((packed))` and must remain byte-for-byte identical in `firmware-receiver/include/main.h` and `firmware-button-box/include/main.h`.
- Both firmwares guard ESP-NOW callback signatures with `#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)` (`const esp_now_recv_info_t *` / `const esp_now_send_info_t *`) vs `#else` (`const uint8_t *mac_addr`) so builds succeed across ESP32 Arduino core 2.x and 3.x.

## 7. Version Synchronization (`bump-version.js`)

- Never edit version strings in a single file manually. Run `node .agents/skills/release-ipad/scripts/bump-version.js [patch|minor|major|X.Y.Z]`, which atomically updates all 6 manifests (`host-app/package.json`, `host-app/package-lock.json`, `host-app/src-tauri/tauri.conf.json`, `host-app/src-tauri/Cargo.toml`, `host-app/src-tauri/gen/apple/project.yml`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`), followed by `xcodegen generate` in `host-app/src-tauri/gen/apple/`.

## 8. Error Boundaries, Toast Surface & Automated Checks (`host-app/`)

- **Error Boundaries & Toasts:** Wrap crash-prone subtrees with `ErrorBoundary` (`host-app/src/components/ui/composite/error-boundary.tsx`), currently mounted at root (`App.tsx`), projector presenter (`ProjectorView.tsx`), and mode admin (`RoundControlCenter.tsx`). Surface non-blocking errors/confirmations via `useToast()` (`host-app/src/contexts/ToastContext.tsx`, rendered by `ToastViewport` in `host-app/src/components/ui/composite/toast.tsx`).
- **Unit Tests (`npm test`):** Vitest + React Testing Library (`host-app/vite.config.ts` `test` block, `jsdom` environment, `@tauri-apps/api/{core,event}` mocked in `host-app/src/test/setup.ts`).
- **Lint (`npm run lint`):** ESLint flat config (`host-app/eslint.config.js`) using `@babel/eslint-parser` (`ADR-018`) with `react-hooks`, `jsx-a11y`, and `no-restricted-syntax` rules; `./scripts/check-ui-gates.sh` enforces UI ratchet gates (`scripts/ui-gates-baseline.txt`).

## 9. Typed `localStorage` Persistence (`usePersistentState` & `StorageCodec<T>`)

- Persist React state to `localStorage` through `usePersistentState(key, codec, opts)` (`host-app/src/hooks/infra/usePersistentState.ts`) using `StorageKey` (`host-app/src/types/enums.ts`) and typed codecs (`booleanCodec`, `clampedNumberCodec`, `stringCodec`, `nullableStringCodec`, `enumCodec`, `jsonCodec`) from `host-app/src/lib/storage.ts` (`readStorage` / `writeStorage` wrap SSR and quota `try/catch` guards).
- Pass `{ sync: true }` when changes must propagate across same-origin windows via `StorageEvent` (used by `useI18n` and `useProjectorSettings`).
- Group related keys into domain hooks such as `useProjectorSettings` (`host-app/src/hooks/useProjectorSettings.ts`) rather than duplicating `localStorage` state across `OperatorApp.tsx` and `ProjectorApp.tsx`.

_Last curated: 2026-11-13 (UI-T-020 persistent state & projector settings)_
