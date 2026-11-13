# Codebase Map — Quest Hub

**Rule Reference:** `.agents/rules/modular-architecture-and-file-size.md` (soft warning: 600 lines, hard ceiling: 800 lines; pure data/dictionary files exempt).

## 1. Repository Directory & Module Map

| Path | Responsibility |
| :--- | :--- |
| `firmware-receiver/` | ESP32 Receiver Hub PlatformIO project (`esp32dev`). `firmware-receiver/include/main.h` (packets, `ButtonBoxDevice`, `ButtonAnimMode`), `firmware-receiver/src/main.cpp` (Wi-Fi Ch. 1 MAC `DE:AD:BE:EF:32:01`, ESP-NOW, BLE NUS `QuestHub-Receiver`, USB Serial parser, NVS `Preferences`). |
| `firmware-button-box/` | ESP32-C3 Wireless Button Box PlatformIO project (`esp32-c3-devkitm-1`). `firmware-button-box/include/main.h` (pins `GPIO 3`/`GPIO 4`, 32 LEDs, structs, `LedState`), `firmware-button-box/src/main.cpp` (debounce, ESP-NOW TX/RX, 6 FastLED animations, 10-min deep sleep + RTC RAM). |
| `host-app/src/App.tsx` | Top-level React shell: `ErrorBoundary` + `Suspense` wrapper routing `?view=projector` via `isProjectorView()` (`host-app/src/lib/appView.ts`) to lazy `OperatorApp` (`components/App/OperatorApp.tsx`) or `ProjectorApp` (`components/App/ProjectorApp.tsx`). |
| `host-app/src/types/` | `host-app/src/types/enums.ts` (all canonical enums including `StorageKey`, `ModalId`, `SyncMessageType`, `TauriEventName`, `AppView`), `host-app/src/types/team.ts` (team/session/roster models), `host-app/src/types/sound.ts` (sound config types). |
| `host-app/src/constants/` | App-wide constants (`host-app/src/constants/index.ts`: `SYNC_CHANNEL_NAME`, `PALETTE_OFF_ID`, `DEFAULT_PALETTE_ID`, `PROJECTOR_VIEW_QUERY`), re-exported via `host-app/src/lib/constants.ts`. |
| `host-app/src/contexts/` | Shared React Context providers: `ToastContext.tsx` (`ToastProvider`, `useToast`), `I18nContext.tsx` (`I18nProvider`, `useI18nContext`, `useT`), and `SettingsContext.tsx` (`SettingsProvider`, `SettingsLightingProvider`, `useSettingsState`, `useSettingsActions`, `useProjectorSettingsContext`, `useLightingSettings`, `useLightingActions`). |
| `host-app/src/modes/` | Pure mode hooks & metadata: `host-app/src/modes/config.ts` (`MODE_METADATA_CONFIG`, `getAssignmentMode`, `getButtonDisplayLabel`), `host-app/src/modes/types.ts` (`ButtonBox`, `GameStateSync`, movie/picture models), `host-app/src/modes/index.ts` barrel, and 11 mode folders (`simple`, `firstWin`, `pressAll`, `colorMatch`, `simon`, `hotPotato`, `fastestFinger`, `whackMole`, `elimination`, `guessMovie`, `guessPicture`). |
| `host-app/src/hooks/` | Stateful orchestration hooks: `infra/*` (12 shared hooks: `useLatest`, `useEventCallback`, `useTauriEvent`, `useButtonEvent`, `usePlatform`, `useExternalDisplay`, `useGlobalHotkeys`, `useDisclosure`, `useTransientMessage`, `useAsyncAction`, `useNow`, `usePersistentState`), `projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts`, `useProjectorSettings.ts`, `useI18n.ts`, `useSerialConnection.ts`, `useButtonBox.ts`, `useTeamManager.ts`, `useSoundEffects.ts`, `useAccessibilityPermission.ts`. |
| `host-app/src/services/` | Imperative singletons & IndexedDB stores: `serialReceiver.ts` (Tauri transport wrapper + ASCII command builders), `soundEngine.ts` (Web Audio synthesizer + custom audio playback; synth packs in `services/sound/packs/`), `pictureStorage.ts`, `customSoundStorage.ts`. |
| `host-app/src/components/` | Operator & spectator UI: `App/{OperatorApp,ProjectorApp}.tsx`, `IpadToolbar.tsx`, `Sidebar.tsx` + `Sidebar/`, `DeviceGrid.tsx`, `DeviceCard.tsx` + `DeviceCard/`, `ModeSelector.tsx`, `RoundControlCenter.tsx` + `RoundControlCenter/`, `ProjectorView.tsx` + `ProjectorView/`, `BoxAssignment/`, `TeamManager/`, `MovieManager/`, `PictureManager/`, `Settings/` + `Settings/tabs/`, `Console.tsx`, `AccessibilityPermissionBanner.tsx`. |
| `host-app/src/components/modes/` | Per-mode UI pairs: `<mode>/admin-controls.tsx` (operator controls inside `RoundControlCenter`) and `<mode>/presenter-view.tsx` (spectator canvas inside `ProjectorView`). |
| `host-app/src/components/ui/` | Consolidated UI library re-exported via `host-app/src/components/ui/index.ts`: `primitives/` (`alert`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `select`, `separator`, `sheet`, `switch`, `tabs`, `tooltip`), `composite/` (`alert-banner`, `color-picker`, `confirm-dialog`, `console-viewer`, `error-boundary`, `feedback-badge`, `field`, `glass-card`, `icon-tile`, `keybinding-input`, `modal-shell`, `monospace-readout`, `progress`, `scoreboard`, `segmented-control`, `settings-row`, `sidebar-action-button`, `status-badge`, `stepper`, `toast`), and `layout/` (`bento-grid`, `empty-state`, `grid`). |
| `host-app/src/data/` | Static presets & seed datasets: `palettes.ts` (9 LED/UI palettes + `PALETTE_OFF_ID`), `defaultRosters.ts`, `defaultMovies.ts` (emoji movie catalog). |
| `host-app/src/lib/` | Pure helpers: `utils.ts` (`cn`), `storage.ts` (`readStorage`, `writeStorage`, `StorageCodec<T>` + codecs), `appView.ts` (`getAppView`, `isProjectorView`), `constants.ts` (re-export of `@/constants`), `imageOptimizer.ts` (canvas resize/compression for pictures & backgrounds), `nameGenerator.ts` (EN/RU team & solo name generator). |
| `host-app/src/test/` & `host-app/eslint.config.js` | Vitest + RTL setup & unit tests (`setup.ts`, `useI18n.test.ts`, `i18nContext.test.tsx`, `settingsContext.test.tsx`, `modeConfig.test.ts`, `errorBoundary.test.tsx`, `usePersistentState.test.ts`, `useInfraEvents.test.tsx`, `useInfraUi.test.tsx`, `useProjectorSync.test.tsx`, `uiComposites.test.tsx` — `10` files, `74` tests) and ESLint flat config (`@babel/eslint-parser`, `react-hooks`, `jsx-a11y`, `no-restricted-syntax`, `no-restricted-imports`). |
| `host-app/src-tauri/src/` | Rust backend: `lib.rs` (Tauri builder, window/iOS FFI commands, macOS dock icon & system tray, `save_json_file`), `serial.rs` (`serialport` thread, `handle_serial_line`, `AppState`, Accessibility check), `ble.rs` (`btleplug` NUS scan/connect/notify/write), `macros.rs` (`enigo` keystroke synthesis). |
| `host-app/src-tauri/gen/apple/` | `xcodegen` spec (`project.yml`), iOS `Info.plist`, entitlements, and Swift native display manager `host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift`. |
| `docs/` | Bilingual product chapters & feature specs (`docs/en/`, `docs/ru/`, `docs/en/features/`, `docs/ru/features/`), architecture/code reviews (`docs/reviews/`), living debt register (`docs/technical-debt.md`), and engineering memory bank (`docs/memory-bank/`). |
| `pages/` | Static Cloudflare Pages site (`index.html`, `architecture.html`, `privacy.html`, `support.html`, `styles.css`, `wrangler.toml`). |
| `.agents/` & `scripts/` | Agent guidelines (`.agents/AGENTS.md`), modular rules (`.agents/rules/`, including glob-scoped `.agents/rules/ipados-hig.md`), 8 role entrypoints + subfolders (`.agents/agents/<name>.md` + `.agents/agents/<name>/`), skills (`.agents/skills/release-ipad/`, `.agents/skills/ipados-design-guidelines/`), and `scripts/check-memory-bank.sh`. |
| `.github/workflows/` | CI/CD macOS build, code-signing, and notarization pipeline (`.github/workflows/release.yml`). |

## 2. Hotspots (Source Files > 600 Lines, Verified via `wc -l`)

| Lines | File | Classification & Splitting Guidance |
| ---: | :--- | :--- |
| 1310 | `host-app/src/hooks/useI18n.ts` | **Exempt** EN/RU dictionary (`translations`), but > 1,200 lines — split per domain namespace under `src/i18n/` if expanding significantly. |
| 1303 | `host-app/src/data/defaultMovies.ts` | **Exempt** static dataset (bilingual emoji movie catalog). |
| 990 | `firmware-receiver/src/main.cpp` | **Over 800-line hard ceiling.** Combines BLE NUS, NVS registry, ESP-NOW, and 23-opcode `processCommand`; split into `ble_nus`, `registry_nvs`, `espnow_link`, and `serial_protocol` units when modifying. |
| 781 | `host-app/src/hooks/useTeamManager.ts` | **Soft warning (> 600).** Owns templates, session teams, box assignments, turn queue, and Grand Prix math; split storage/scoring helpers when extending. |
| 753 | `host-app/src/modes/guessPicture/index.ts` | **Soft warning (> 600).** Extract category/CRUD helpers from round FSM hook if growing. |
| 693 | `host-app/src/components/TeamManager/TeamManagerModal.tsx` | **Soft warning (> 600).** Split roster editor vs preset template tab panels if adding features. |
| 654 | `host-app/src/components/PictureManager/picture-manager-modal.tsx` | **Soft warning (> 600).** Keep below 800 or extract upload/grid subviews. |
| 648 | `host-app/src/components/MovieManager/movie-manager-modal.tsx` | **Soft warning (> 600).** Keep below 800 or extract movie form/playlist subviews. |
| 640 | `host-app/src/modes/guessMovie/index.ts` | **Soft warning (> 600).** Extract playlist/import-export helpers if growing. |

## 3. Where to Put New Code

- **New game mode (`OperatingMode` index `N`, feature `20+N`)**:
  1. Add enum member to `OperatingMode` (and any phase/status enums) in `host-app/src/types/enums.ts` and re-export in `host-app/src/modes/types.ts`.
  2. Register `ModeMetadata` in `host-app/src/modes/config.ts` (`MODE_METADATA_CONFIG`).
  3. Implement headless FSM hook `use<Mode>Mode` in `host-app/src/modes/<mode>/index.ts` and export from `host-app/src/modes/index.ts`; sync projector fields via `GameStateSync` (`host-app/src/modes/types.ts`).
  4. Build `host-app/src/components/modes/<mode>/admin-controls.tsx` (mount in `RoundControlCenter.tsx`) and `presenter-view.tsx` (mount in `ProjectorView.tsx`).
  5. Add EN + RU strings in `host-app/src/hooks/useI18n.ts`.
- **New Serial / BLE hardware command**: Define parser branch in `firmware-receiver/src/main.cpp` → `processCommand`, add typed wrapper method on `SerialReceiverService` in `host-app/src/services/serialReceiver.ts`, and update `docs/en/03_serial_protocol.md` + `docs/ru/03_serial_protocol.md`.
- **New ESP-NOW field or animation**: Update `button_box_packet_t` / `receiver_packet_t` identically in **both** `firmware-receiver/include/main.h` and `firmware-button-box/include/main.h`.
- **New Tauri native command**: Implement in `host-app/src-tauri/src/serial.rs`, `ble.rs`, or `lib.rs` (with `#[cfg(target_os = "ios")]` / `#[cfg(not(target_os = "ios"))]` guards where needed) and register in **both** `ios` and `not(ios)` `tauri::generate_handler![]` blocks in `host-app/src-tauri/src/lib.rs`.
- **New reusable UI primitive or composite**: Place base Radix/Tailwind primitives in `host-app/src/components/ui/primitives/` and composed widgets in `host-app/src/components/ui/composite/` or `layout/`, export from `host-app/src/components/ui/index.ts`, enforce `min-h-11` (`44pt`) touch targets on interactive elements, and import via `@/components/ui` (`no-restricted-imports`).
- **New `localStorage`-persisted state**: Add a `StorageKey` member in `host-app/src/types/enums.ts` and use `usePersistentState` (`host-app/src/hooks/infra/usePersistentState.ts`) with a `StorageCodec<T>` from `host-app/src/lib/storage.ts` (avoid direct `localStorage` calls).
- **New shared event, timer, or platform hook**: Reuse `host-app/src/hooks/infra/` (`useLatest`, `useEventCallback`, `useTauriEvent`, `useButtonEvent`, `usePlatform`, `useExternalDisplay`, `useGlobalHotkeys`, `useDisclosure`, `useTransientMessage`, `useAsyncAction`, `useNow`) rather than duplicating `unlisten` cleanup, `setTimeout` timers, or `invoke("is_ios")` checks in feature hooks/components.

_Last curated: 2026-11-13 (Phase 3 UI-T-030..031 I18nContext & SettingsContext)_
