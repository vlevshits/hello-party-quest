# Conventions & Proven Code Patterns

**Rule References:** `.agents/rules/code-standards.md` · `.agents/rules/ui-design-guidelines.md` · `.agents/rules/modular-architecture-and-file-size.md`

## 1. Strict TypeScript Enums & Constants Registry (Zero Magic Strings)

All mode indices, FSM statuses, phases, assignment models, scoring systems, sound events/packs, LED animations, projector zoom presets, storage keys, modal/tab IDs, sync message types, Tauri event names, and app views live in `host-app/src/types/enums.ts` (re-exported via `host-app/src/modes/types.ts`):
- Always branch and pass props using `OperatingMode`, `RoundStatus`, `BoxEventStatus`, `ButtonAssignmentMode`, `GameFormat`, `ScoringMode`, `SoundEffectType`, `SoundPackId`, `ButtonAnimationMode`, `ProjectorZoomPreset`, `StorageKey`, `ModalId`, `ManagerTabId`, `TeamManagerTabId`, `DeviceFlashType`, `ConfirmVariant`, `SyncMessageType`, `TauriEventName`, `AppView` — never raw string/number literals.
- App-wide constants (`SYNC_CHANNEL_NAME`, `PALETTE_OFF_ID`, `DEFAULT_PALETTE_ID`, `PROJECTOR_VIEW_QUERY`) live in `host-app/src/constants/index.ts` (re-exported via `host-app/src/lib/constants.ts`); view routing helper `isProjectorView()` / `getAppView()` lives in `host-app/src/lib/appView.ts`.
- Keep enum string values aligned with firmware ASCII tokens where they cross the wire (e.g., `BoxEventStatus.Pressed = "PRESSED"`, `ButtonAnimationMode.Breathing = "BREATHING"`).

## 2. Bilingual Localization (`I18nContext`, `useI18n` & `t()`)

- Every user-visible string in `host-app/src/` must come from `t("key")` via `useT()` / `useI18nContext()` (`host-app/src/contexts/I18nContext.tsx`) or `useI18n()` (`host-app/src/hooks/useI18n.ts`, a 7-line barrel re-exporting `host-app/src/i18n/index.ts`); `I18nProvider` is mounted at root in `host-app/src/main.tsx` around `ToastProvider` and `App`. Never prop-drill `t` or `language` (`G6_t_prop_drilling = 0`). Shared UI primitives that may render outside `I18nProvider` in tests/fallbacks (`DialogContent`, `SheetContent`) use `useOptionalT()` (`host-app/src/contexts/I18nContext.tsx`) to resolve localized `"close"` safely.
- `translations.en` and `translations.ru` are composed from 6 domain modules (`{common,settings,teams,modes,projector,trivia}.ts`) under `host-app/src/i18n/en/` and `host-app/src/i18n/ru/`, and must contain identical keys (enforced by `host-app/src/test/useI18n.test.ts`); `TranslateFn` is strictly typed as `(key: TranslationKey) => string` and falls back `translations[language][key] || translations.en[key] || key`.
- Cross-window sync: `I18nProvider` persists via `usePersistentState(StorageKey.Lang, ..., { sync: true })` (`host-app/src/hooks/infra/usePersistentState.ts`), and `useProjectorBroadcaster` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`) → `useProjectorReceiver` (`host-app/src/hooks/projector/useProjectorReceiver.ts`) explicitly mirrors `language` into the projector webview.

## 3. Game Mode Module Contract (Headless Hook ↔ Admin Controls ↔ Presenter View)

Each game mode separates state/hardware effects from operator and spectator rendering:
1. **Metadata & Registry (`host-app/src/modes/config.ts`, `host-app/src/modes/registry.ts`)**: Entry in `MODE_METADATA_CONFIG` declaring `nameKey`, `descKey`, `supportsTeamMode`, `supportsSoloMode`, `defaultFormat`, `assignmentStrategy` (`DedicatedPerTeam`, `SharedTeamRotation`, `SoloIndividual`, or `DirectEmulation`), and `border`/`glow` accent classes; entry in `MODE_REGISTRY` (`ModeDefinition`) providing lazy `Admin` and `Presenter` chunks plus `selectProjectorSlice(snap)`. Labels always resolve through `getButtonDisplayLabel(...)`.
2. **Headless Hook (`host-app/src/modes/<mode>/index.ts`)**: Custom hook `use<Mode>Mode({ boxes, ... })` (e.g., `useFirstWinMode` in `host-app/src/modes/firstWin/index.ts`) that:
   - Holds live `boxes` (and mutable mode state needed in callbacks) via `useLatest(boxes)` (`host-app/src/hooks/infra/useLatest.ts`) so event callbacks never read stale closures and refs are never mutated during render.
   - Subscribes to physical/mock button presses via `useButtonEvent` (`host-app/src/hooks/infra/useButtonEvent.ts`) with race-safe async `UnlistenFn` cleanup and a stable callback identity.
   - Drives hardware LEDs/locks via `serialReceiver` (`unlockAll`, `lockOthers`, `setHexColor`, `soloActive`, `highlightWinner`) and audio via `soundEngine.playSfx(SoundEffectType.*)`.
3. **Admin Controls (`host-app/src/components/modes/<mode>/admin-controls.tsx`)**: Instantiates `use<Mode>Mode`, uses `useModeBridge` (`host-app/src/components/modes/shared/use-mode-bridge.ts`, `shallowEqualSync` 1-level nested check) to push `CommonGameStateSync` + per-mode `*SyncState` fields and `isRoundActive` to `GameSessionContext` (or optional callbacks), and renders `ModeHeader` (+ `RoundActions` for `firstWin`, `pressAll`, `hotPotato`; `TriviaTeamLockoutPanel` for `guessMovie` and `guessPicture`) from `host-app/src/components/modes/shared/`. Complex trivia admin panels split into `{SetupPanel,RoundPanel,TeamPanel}.tsx` subpanels.
4. **Presenter View (`host-app/src/components/modes/<mode>/presenter-view.tsx`)**: Purely presentational spectator view (wrapped in `React.memo`) lazy-mounted by `ProjectorView.tsx` via `MODE_REGISTRY[mode].Presenter` with props selected by `selectProjectorSlice(snapshot)` (`ProjectorSnapshot`, `GameStateSync` `v: 2`) — never invokes `serialReceiver` or mutates hardware state.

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

## 8. Error Boundaries, Toast Surface, Async Errors & Automated Checks (`host-app/`)

- **Error Boundaries & Toasts:** Wrap crash-prone subtrees with `ErrorBoundary` (`host-app/src/components/ui/composite/error-boundary.tsx`), currently mounted at root (`App.tsx`), projector presenter (`ProjectorView.tsx`), and mode admin (`RoundControlCenter.tsx`). Surface non-blocking errors/confirmations via `useToast()` (`host-app/src/contexts/ToastContext.tsx`), rendered by `ToastViewport` (`host-app/src/components/ui/composite/toast.tsx`), which uses safe-area bottom/right insets, sets `role="alert"` + `aria-live="assertive"` on `variant === "error"`, and applies `focus-visible:ring-2` on dismiss (`UX-008`).
- **Async Error Handling (`useAsyncAction` + `ToastProvider`):** Route user-visible async actions in `components/**` and `hooks/**` through `useAsyncAction` (`host-app/src/hooks/infra/useAsyncAction.ts`, which logs `console.error(errorMessage, err)` even when `onError` is supplied) + `useToast().toast.error(t("error*"))` (`8` `error*` keys in `host-app/src/i18n/*/common.ts`). Silent `.catch(() => {})` is restricted to annotated `// best-effort:` non-critical calls (`useSoundEffects.ts`, `useMacroGate.ts`). Test harnesses mounting `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, or `GameSessionProvider` must include `ToastProvider` inside `I18nProvider`.
- **UI Barrel, Touch Targets, Reduced Motion & Destructive Guards:** Import all UI components outside `host-app/src/components/ui/**` from the `@/components/ui` barrel (`host-app/src/components/ui/index.ts`, enforced by `no-restricted-imports` in `host-app/eslint.config.js`). Interactive primitives and composites (`Button`, `Select`, `Input`, `Checkbox`, `Switch` `min-h-11 min-w-11` hit area, `SegmentedControl` `size="md"`, `DialogContent`/`SheetContent` close buttons, `ModalShell` tabs, `SidebarActionButton`, `ModeHeader`, `SessionTab` preset input) enforce `min-h-11` (`44pt` iPad touch target); `host-app/src/index.css` disables `.animate-pulse`, `.animate-ping`, `.animate-spin`, and `.animate-bounce` under `@media (prefers-reduced-motion: reduce)` (`UX-005`); `DialogContent`/`SheetContent` resolve `closeLabel ?? useOptionalT()?.("close") ?? "Close"`; and `ConfirmDialog` (`ConfirmVariant.Danger`) guards destructive delete/score-reset actions in `TeamManager`, `PictureManager`, and `MovieManager`.
- **Unit Tests (`npm test`):** Vitest + React Testing Library (`host-app/vite.config.ts` `test` block, `jsdom` environment, `@tauri-apps/api/{core,event}` mocked in `host-app/src/test/setup.ts`; `17` test suites, `113` tests including `defaultMovies.test.ts`, `i18nContext.test.tsx`, `settingsContext.test.tsx`, `connectionDevicesContext.test.tsx`, `teamsContext.test.tsx`, `gameSessionShellContext.test.tsx`, `teamReducers.test.ts`, `modeShared.test.tsx`, `modeRegistry.test.ts`, and `uiComposites.test.tsx`).
- **Strict TypeScript, Lint & Ratchet Gates (`tsc --noEmit`, `npm run lint`, `./scripts/check-ui-gates.sh`):** `host-app/tsconfig.json` enables `"noUncheckedIndexedAccess": true` (with `COLOR_PALETTE_PRESETS` and `DEFAULT_MOVIES` typed as `[T, ...T[]]`, `G5_type_escape = 0`). ESLint flat config (`host-app/eslint.config.js`) uses `@babel/eslint-parser` (`ADR-018`) with `react-hooks`, `jsx-a11y` (`"error"` on hardened a11y components/primitives, `"warn"` elsewhere), `no-restricted-syntax`, and `no-restricted-imports`; `./scripts/check-ui-gates.sh` enforces all 12 UI ratchet gates (`scripts/ui-gates-baseline.txt`, with `G2_raw_elements=0`, `G3_direct_storage=34`, `G6_t_prop_drilling=0`, `G9_ui_name_collisions=0`, `G10_tauri_in_components=0`, and `G12_index_keys=5`).

## 9. Typed `localStorage` Persistence (`usePersistentState` & `StorageCodec<T>`)

- Persist React state to `localStorage` through `usePersistentState(key, codec, opts)` (`host-app/src/hooks/infra/usePersistentState.ts`) using `StorageKey` (`host-app/src/types/enums.ts`) and typed codecs (`booleanCodec`, `clampedNumberCodec`, `stringCodec`, `nullableStringCodec`, `enumCodec`, `jsonCodec`) from `host-app/src/lib/storage.ts` (`readStorage` / `writeStorage` wrap SSR and quota `try/catch` guards).
- Pass `{ sync: true }` when changes must propagate across same-origin windows via `StorageEvent` (used by `useI18n` and `useProjectorSettings`).
- Group related keys into domain hooks and split state/actions contexts: `SettingsProvider` (`host-app/src/contexts/SettingsContext.tsx`) composes `useProjectorSettings` (`host-app/src/hooks/useProjectorSettings.ts`) + `StorageKey.TestMode` with identity-stable `useEventCallback` actions for `OperatorApp`, `ProjectorApp`, `GeneralSettingsModal`, `IpadToolbar`, and `DeviceGrid`, while `SettingsLightingProvider` bridges `useButtonBox` lighting state/actions inside `OperatorAppContent` (with safe defaults in `SettingsProvider` for `ProjectorApp`).

## 10. Shared Infrastructure Hooks & Ref Safety (`host-app/src/hooks/infra/`)

- **Event & callback stability**: `useLatest(value)` updates `ref.current` inside `useInsertionEffect` (never during render); `useEventCallback(fn)` wraps `useLatest` + `useCallback` for stable handler identity. Always include `useLatest` refs in `useEffect`/`useCallback` dependency arrays so `eslint-plugin-react-hooks` `exhaustive-deps` passes cleanly.
- **Event subscriptions**: Use `useTauriEvent(eventName, handler, enabled)` for Tauri backend events and `useButtonEvent(handler, enabled)` for `serialReceiver.onButtonEvent` — both handle `disposed` flags across async `listen()` resolution.
- **Platform, display & UI utilities**: Use `usePlatform()` (module-cached `is_ios` IPC), `useExternalDisplay()` (`hasExternalDisplay`, `openProjector`), `useGlobalHotkeys(handlers, enabled)` (ignores `INPUT`/`TEXTAREA`/`SELECT`/`contentEditable`), `useTransientMessage(ms)` (auto-clearing feedback with unmount cleanup), `useDisclosure()`, `useAsyncAction()`, and `useNow(intervalMs, enabled)`.

## 11. Frequency-Separated Contexts & Selector Stores (`OperatorApp`)

- **Provider hierarchy (`host-app/src/components/App/OperatorApp.tsx`):** `SettingsProvider` → `ConnectionProvider` → `DevicesProvider` (layering `SettingsLightingProvider`) → `TeamsProvider` → `GameSessionProvider` → `ShellUiProvider`.
- **State vs. actions split:** Each domain context (`SettingsContext`, `ConnectionContext`, `DevicesContext`, `TeamsContext`, `GameSessionContext`, `ShellUiContext`) exposes separate state and `useEventCallback`-stabilized actions contexts so action-only consumers never re-render on state ticks.
- **Selector subscriptions (`useSyncExternalStore`):** `GameSessionContext.tsx` exposes `useGameState(selector, eq?)` backed by `GameStateStore` (so `DeviceCard` and `OperatorShell` ignore unrelated `<= 10 Hz` `gameState` ticks, isolated inside `ProjectorSyncBridge`), and `TeamsContext.tsx` exposes `useTeamsSelector`, `useBoxTeam`, `useTeam`, `useActiveTeam`, and `useTeamSelectOptions`.
- **Breaking `Devices <-> Teams` cycles:** `TeamsProvider` sits inside `DevicesProvider` and registers its Buzz-to-Assign press interceptor via `registerPhysicalPressInterceptor` rather than passing callbacks down from `OperatorApp`.

_Last curated: 2026-11-14 (UX-005 reduced-motion, UX-008 ToastViewport, ModeHeader min-h-11)_
