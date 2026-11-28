# Architecture Decision Log (`ADR-NNN`)

Stable sequential log of cross-cutting architectural decisions inferred from the repository and `git log`. Never renumber entries; strike superseded items (`~~ADR-00X~~ — superseded by ADR-00Y`).

---

### ADR-001: Tauri v2 + React 19 Single Codebase for macOS & iPadOS
- **Context:** The host console needs low-level USB UART, CoreBluetooth BLE, OS keyboard macro synthesis on macOS, and native external-screen breakout on iPadOS while sharing all 11 game modes and UI.
- **Decision:** Build `host-app/` on **Tauri v2** (`host-app/src-tauri/Cargo.toml`) with a single **React 19 + TypeScript + Tailwind v4** frontend (`host-app/package.json`), gating desktop-only crates (`serialport`, `enigo`, `rfd`, `objc2-app-kit`) behind `#[cfg(not(target_os = "ios"))]` and iPadOS display FFI behind `#[cfg(target_os = "ios")]` in `host-app/src-tauri/src/lib.rs`.
- **Consequences:** One UI/game-logic codebase serves both platforms; every `#[tauri::command]` must compile (or stub cleanly) across both `ios` and `not(ios)` targets.

### ADR-002: ESP-NOW on Locked Wi-Fi Channel 1 with Custom Hub MAC `DE:AD:BE:EF:32:01`
- **Context:** Quiz buzzer games require deterministic sub-5 ms wireless latency without Wi-Fi router association or manual per-box IP/MAC configuration.
- **Decision:** Run ESP-NOW over Wi-Fi Station mode locked to **Channel 1** (`esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE)`), override the Receiver Hub STA MAC to `DE:AD:BE:EF:32:01` (`firmware-receiver/src/main.cpp` → `initWiFi`), and hardcode `receiverMac` in `firmware-button-box/src/main.cpp` using fixed packed structs (`button_box_packet_t` 2B/5B, `receiver_packet_t` 6B). Standardize button boxes on `esp32-c3-devkitm-1` (legacy C6 subproject removed in `e78d8f1`).
- **Consequences:** Zero-config over-the-air pairing (`ANNOUNCE` → dynamic `box_id` + NVS persistence in `Preferences` `"receiver-hub"`); only one active hub can operate on Channel 1 in RF range at a time.

### ADR-003: Dual USB Serial + BLE Nordic UART Service (NUS) Sharing One ASCII Protocol
- **Context:** macOS supports wired USB-UART dongles, whereas iPadOS blocks raw USB CDC serial for non-MFi accessories (`serial.rs` returns an explicit iOS error).
- **Decision:** Expose identical `\n`-delimited ASCII commands and telemetry simultaneously over `Serial` (`115200` baud) and BLE NUS (`QuestHub-Receiver`, service `6e400001-b5a3-f393-e0a9-e50e24dcca9e`, `-DCONFIG_ESP_COEX_SW_COEXIST_ENABLE=1` with `huge_app.csv` in `firmware-receiver/platformio.ini`). Route both streams into `serial::handle_serial_line` in Rust and wrap outgoing commands in `SerialReceiverService` (`host-app/src/services/serialReceiver.ts`).
- **Consequences:** Zero protocol divergence between USB and BLE; iPadOS automatically locks `connectionMode` to `"ble"` (`host-app/src/hooks/useSerialConnection.ts`).

### ADR-004: Single-Entrypoint Projector View with Dual `BroadcastChannel` + WebKit Bridge Sync
- **Context:** Spectators need a clean, zero-chrome presentation screen (`?view=projector`) on both macOS secondary windows and iPadOS USB-C/HDMI/AirPlay displays (`ExternalDisplayManager.swift`), including offline/standalone iPad preview.
- **Decision:** Render `ProjectorView` from `host-app/src/App.tsx` when `?view=projector` is present. On macOS, spawn a second Tauri `WebviewWindow`; on iPadOS, call C FFI `open_ios_projector_view` (`host-app/src-tauri/gen/apple/Sources/quest-hub/ExternalDisplayManager.swift`) to attach a `UIWindow` + `WKWebView` to an external `UIScreen` (with a full-screen modal `UIViewController` fallback when no external screen is attached). Synchronize state across `host-app/src/hooks/projector/{syncChannel,useProjectorBroadcaster,useProjectorReceiver}.ts` over **both** a single long-lived `BroadcastChannel("quest-hub-sync")` (`<= 10 Hz` / `100 ms` trailing throttle on broadcaster, `useReducer` on receiver) and WebKit `WKScriptMessageHandler` (`projectorSync` / `requestProjectorSync` → base64 `window.postMessage`).
- **Consequences:** Works identically across desktop multi-window and iOS file-URL `WKWebView` sandboxes where `BroadcastChannel` does not cross separate `WKWebView` instances.

### ADR-005: Client-Side Canvas Image Compression + IndexedDB Media Persistence
- **Context:** Storing custom picture sets (`GuessPicture`), projector wallpapers, and uploaded audio files (`Custom` sound pack) as raw base64 data URIs in `localStorage` hits WebKit's ~5 MB quota and spikes iPad memory.
- **Decision:** Downscale and JPEG-compress uploaded images client-side on an HTML5 `<canvas>` (`optimizeImageFile` / `optimizeImageFiles` in `host-app/src/lib/imageOptimizer.ts` — `maxDimension = 1920`, JPEG `quality = 0.85`, throttled batches of `3`, SVG pass-through), then persist picture sets in IndexedDB `quest_hub_picture_db` (`host-app/src/services/pictureStorage.ts`) and custom SFX in `quest_hub_sound_db` (`host-app/src/services/customSoundStorage.ts`), keeping silent `try/catch` `localStorage` fallbacks and one-time migration from `quest_hub_guess_picture_sets_v1`.
- **Consequences:** Large image/audio packs fit comfortably in browser storage on iPadOS and macOS without `QuotaExceededError` crashes (once `savePictureSets` is wired on edit — see [gotchas.md](gotchas.md) `GOT-013` / [TD-004](../technical-debt.md)).

### ADR-006: Procedural Web Audio Synthesizer + Custom Pack Override (`SoundEngine`)
- **Context:** Bundling dozens of static audio files bloats the app and limits tonal variety across game modes.
- **Decision:** Synthesize 4 built-in sound packs (`TV_QUIZ`, `CLASSIC_ARCADE`, `MINIMAL_DIGITAL`, `CARTOON_FUN`) across 7 `SoundEffectType` cues procedurally via the Web Audio API in `host-app/src/services/soundEngine.ts`, while supporting user-uploaded file overrides under `SoundPackId.Custom`.
- **Consequences:** Instant zero-network playback for all 4 built-in themes with full customizability when `CUSTOM` is selected.

### ADR-007: Four-Model Button Assignment Architecture (`MODE_METADATA_CONFIG`)
- **Context:** Some modes map 1 button per team (duels/quizzes), some share all buttons sequentially per team turn (arcade/memory), some are individual free-for-all, and Mode 0 is pure macro routing.
- **Decision:** Centralize mode capabilities in `host-app/src/modes/config.ts` (`MODE_METADATA_CONFIG`), resolving `(OperatingMode, GameFormat)` to one of four `ButtonAssignmentMode` values (`DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, `SOLO_INDIVIDUAL`), enforced with 1:1 unique team-to-box bindings and `Buzz-to-Assign` in `host-app/src/hooks/useTeamManager.ts`.
- **Consequences:** Switching modes or `GameFormat` deterministically adapts device labels (`getButtonDisplayLabel`), turn banners (`TeamTurnBanner.tsx`), and LED team colors without per-mode ad-hoc wiring.

### ADR-008: Event-Driven Device Presence & Deep-Sleep RTC Retention (No Poll Timeout Offline Flag)
- **Context:** Battery-powered ESP32-C3 boxes sleep after 10 minutes (`INACTIVITY_TIMEOUT = 600000` in `firmware-button-box/include/main.h`) and wake instantly on GPIO 3 press; host-side heartbeat-timeout polling previously marked idle/sleeping boxes as offline falsely.
- **Decision:** Persist box `boxId`, RGB, `animMode`, and `isLocked` in `RTC_DATA_ATTR` across deep sleep (`firmware-button-box/src/main.cpp`), re-sync session config on `:CONNECTED` (> 8 s gap on hub) in `host-app/src/hooks/useButtonBox.ts`, and keep boxes online in the host UI until explicit `UNREGISTERED`, `RESET_ALL`, transport disconnect, or manual simulated disconnect.
- **Consequences:** Seamless wake-on-press UX without false offline flicker during long host explanations.

### ADR-009: Hardware-Free Test Mode Routed Through Native `emulate_button_press`
- **Context:** Developers, QA (`qa-analyst`), and hosts preparing sessions without an ESP32 dongle need to exercise all 11 game modes and Buzz-to-Assign flows.
- **Decision:** Provide a persistent `isTestMode` toggle (`quest_hub_test_mode` in `host-app/src/App.tsx` / `IpadToolbar.tsx`) that seeds 4 mock boxes (`createMockBoxes` in `host-app/src/hooks/useButtonBox.ts`) and routes card `"Click"` actions through `serialReceiver.emulateButtonPress` → Rust `emulate_button_press` → `handle_serial_line("BOX_ID:<id>:STATUS:PRESSED")`, with a pure-frontend `catch` fallback when running in plain Vite browser preview.
- **Consequences:** Identical event dispatch in Tauri desktop/iOS builds and browser-only Playwright tests.

### ADR-010: shadcn/ui + Tailwind CSS v4 Design System & Six-File Version Lockstep
- **Context:** Bespoke CSS and manual version edits caused visual inconsistency and Apple bundle version mismatches.
- **Decision:** Standardize UI primitives on **shadcn/ui** (Radix UI + CVA + Tailwind v4 `@tailwindcss/vite` in `host-app/components.json` and `host-app/src/components/ui/`) and synchronize release versions across all 6 npm/Cargo/Tauri/Xcode manifests via `.agents/skills/release-ipad/scripts/bump-version.js` + `xcodegen generate`.
- **Consequences:** Consistent dark frosted-glass aesthetic across macOS and iPadOS, and reproducible `.ipa` / GitHub Actions notarized `.dmg` builds.

### ADR-011: Mount-Scoped Mode Plugin Hooks (`RoundControlCenter` + `GameStateSync`)
- **Context:** Running all 11 game mode hooks simultaneously in `App.tsx` would subscribe 11 concurrent `serialReceiver.onButtonEvent` listeners, intervals, and hardware command side effects on every physical buzz.
- **Decision:** Conditionally mount only the active `OperatingMode`'s `<AdminControls />` inside `host-app/src/components/RoundControlCenter.tsx`, which instantiates that mode's headless `use<Mode>Mode` hook (`host-app/src/modes/`), notifies round liveness via `onRoundActiveChange`, and pushes shallow-merged `GameStateSync` snapshots (`host-app/src/modes/types.ts`) upward to `OperatorApp.tsx` → `useProjectorBroadcaster` → `useProjectorReceiver` → `host-app/src/components/ProjectorView.tsx`.
- **Consequences:** Switching modes unmounts the prior mode's timers and `onButtonEvent` subscription automatically; ephemeral round state resets on mode change unless stored in `localStorage` or IndexedDB.

### ADR-012: Software-Only Team Lockouts in Multi-Stage Trivia Modes (`GuessMovie` & `GuessPicture`)
- **Context:** In 3-stage progressive-hint trivia (`OperatingMode.GuessMovie` and `OperatingMode.GuessPicture`), teams buzz in verbally across multiple reveal stages, the host can click `reopenRound` without resetting stages, and desktop keyboard keys (`Team.buttonKey`) can also trigger buzzes alongside physical boxes.
- **Decision:** Enforce buzz capture (`GuessMovieStatus.Buzzed` / `GuessPictureStatus.Buzzed`) and wrong-answer team lockouts (`Team.isLockedOut`) in React hook state (`host-app/src/modes/guessMovie/index.ts` → `handleTeamBuzz` / `handleIncorrect`, `host-app/src/modes/guessPicture/index.ts` → `handleTeamBuzz` / `handleIncorrect`) instead of sending hardware `LOCK_OTHERS` / `LOCK:<id>` commands.
- **Consequences:** Keeps verbal adjudication and `reopenRound` decoupled from hardware lock state, at the cost of no physical LED winner/lockout indication until hardware feedback is wired ([TD-010](../technical-debt.md)).

### ADR-013: macOS Carbon Raw Virtual Keycodes & `AXIsProcessTrusted()` Guard (`macros.rs`)
- **Context:** Calling `enigo::Key::Layout(char)` from background Rust threads (`serialport` reader thread in `host-app/src-tauri/src/serial.rs` or Tokio BLE notification task in `host-app/src-tauri/src/ble.rs`) invokes macOS `TISCopyCurrentKeyboardInputSource` off the main queue and crashes with `SIGTRAP` / `EXC_BREAKPOINT`, and synthesizing events without Accessibility trust terminates the process.
- **Decision:** Check macOS `AXIsProcessTrusted()` via `has_accessibility_permission()` (`host-app/src-tauri/src/serial.rs`, polled in UI by `host-app/src/hooks/useAccessibilityPermission.ts`) before running `macros::trigger_macro`, and map ASCII `[a-z0-9]` directly to Carbon `Events.h` virtual keycodes via `Key::Raw` in `host-app/src-tauri/src/macros.rs` → `char_to_key` (with an iOS no-op stub under `#[cfg(target_os = "ios")]`).
- **Consequences:** Safe low-latency keystroke synthesis from background transport threads on macOS, mapped by physical US QWERTY key position for `[a-z0-9]`.

### ADR-014: Context + One `useSyncExternalStore` Store for Live `gameState` (No Zustand)
- **Context:** `OperatorApp` (`host-app/src/components/App/OperatorApp.tsx`) previously drilled ~40 hook values and `t`/`language`/`teamManager` through 49 components. Adding a new global state library (Zustand/Redux) would expand the dependency surface outside ADR-010.
- **Decision (confirmed by user 2026-11-13):** Split shared UI state into frequency-separated React Contexts (state context + identity-stable actions context across `I18nContext`, `SettingsContext`, `ConnectionContext`, `DevicesContext`, `TeamsContext`, `GameSessionContext`, and `ShellUiContext`) and use a single `useSyncExternalStore` external store (`GameStateStore` + `useGameState(selector, eq?)` in `host-app/src/contexts/GameSessionContext.tsx`) for high-frequency live `gameState` updates (up to 10 Hz) instead of adding Zustand.
- **Consequences:** Eliminates prop drilling and unrelated re-renders (`OperatorApp.tsx` is 114 lines with 0 `useState` calls and `ProjectorSyncBridge` isolates 10 Hz ticks from `OperatorShell`) while staying strictly within the React 19 + ADR-010 dependency stack.

### ADR-015: Canonical `Switch` (`checked`/`onCheckedChange`) and `Input` (`primitives/input.tsx`) Primitive APIs
- **Context:** `host-app/src/components/ui/` previously contained duplicate primitives with incompatible APIs and visuals (`Switch` with `checked`/`onCheckedChange` vs `onChange`/`label`; bare vs labeled `Input`; `Dialog` vs custom `Modal`).
- **Decision (confirmed by user 2026-11-13):** Standardize `Switch` on the `checked`/`onCheckedChange` API (`host-app/src/components/ui/primitives/switch.tsx`), `Input` on `host-app/src/components/ui/primitives/input.tsx`, and confirmation dialogs on Radix `ConfirmDialog` (`host-app/src/components/ui/composite/confirm-dialog.tsx`), consolidating all UI modules into `primitives/`, `composite/`, and `layout/` re-exported via `host-app/src/components/ui/index.ts`.
- **Consequences:** Single Radix-compatible API, zero UI name collisions (`G9_ui_name_collisions = 0`), and consistent dark zinc styling across all feature forms.

### ADR-016: Versioned, Per-Mode-Namespaced `GameStateSync` (`v: 2`) Over `BroadcastChannel`/WebKit Bridge
- **Context:** Flat ~55-field `GameStateSync` envelopes coupled all 11 mode presenters together and risked stale payload shapes across windows.
- **Decision (confirmed by user 2026-11-13):** Structure `GameStateSync` (`host-app/src/modes/types.ts`) with `v: 2`, shared `CommonGameStateSync`, and per-mode `*SyncState` namespaces (`pressAll`, `simon`, `hotPotato`, `fastestFinger`, `whackMole`, `elimination`, `colorMatch`, `guessMovie`, `guessPicture`), plus `ProjectorSnapshot`. `GameStateStore.setState` (`host-app/src/contexts/GameSessionContext.tsx`) merges `common` and stamps `v: 2`, `useProjectorBroadcaster` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`) stamps `v: 2`, and `parseStateSyncMessage` (`host-app/src/hooks/projector/syncChannel.ts`) rejects any incoming `gameState` where `v !== 2`.
- **Consequences:** Mode presenter props are strongly sliced per mode (`selectProjectorSlice(snap)` in `host-app/src/modes/registry.ts`) and decoupled from unrelated modes' fields.

### ADR-017: Lazy `MODE_REGISTRY` with `Admin`/`Presenter` Pairs (Extends ADR-011)
- **Context:** `RoundControlCenter.tsx` and `ProjectorView.tsx` previously maintained parallel 11-branch `mode === OperatingMode.X` JSX ladders.
- **Decision (confirmed by user 2026-11-13):** Extend ADR-011 with `MODE_REGISTRY` (`host-app/src/modes/registry.ts`) mapping each `OperatingMode` to `ModeMetadata` (with `border`/`glow` in `host-app/src/modes/config.ts`), lazy `Admin` and `Presenter` components (`React.lazy`), and `selectProjectorSlice(snap)`. `RoundControlCenter.tsx` (`82` lines) and `ProjectorView.tsx` (`137` lines) dispatch solely through `MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple]`.
- **Consequences:** Adding or modifying a game mode touches one registry entry instead of two manual switch ladders; Vite builds `11` separate `admin-controls` chunks and `11` separate `presenter-view` chunks so `ProjectorApp` does not bundle `admin-controls` or `defaultMovies`.

### ADR-018: ESLint `@babel/eslint-parser` for TypeScript `~7.0.2` (`host-app/eslint.config.js`)
- **Context:** `host-app/package.json` uses `typescript@~7.0.2` (`1d0549c`), which `typescript-eslint` 8.x rejects at load time.
- **Decision:** Configure ESLint flat config (`host-app/eslint.config.js`) with `@babel/eslint-parser` (`@babel/preset-react` automatic runtime + `@babel/preset-typescript`), `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` (`"error"` severity on hardened a11y components/primitives: `IpadToolbar.tsx`, `ModeSelector.tsx`, `PictureManager/**`, `MovieManager/**`, `ui/primitives/{switch,dialog,sheet}.tsx`, `ui/composite/toast.tsx`, `ui/layout/bento-grid.tsx`; `"warn"` elsewhere), `no-restricted-syntax` guards banning direct `localStorage` access and raw `"quest_hub_*"` string literals outside `enums.ts`, and `no-restricted-imports` (`warn`) enforcing `@/components/ui` barrel imports outside `src/components/ui/**`.
- **Consequences:** `npm run lint` enforces React Hooks, accessibility, and `StorageKey` discipline without downgrading TypeScript 7.

### ADR-019: Shared Infra Hooks with `useInsertionEffect`-Backed `useLatest`
- **Context:** Game modes and UI components previously duplicated render-time `boxesRef` writes, async `listen`/`onButtonEvent` cleanup, `is_ios` / external display IPC, global `keydown` listeners, and `setTimeout` feedback timers.
- **Decision:** Centralize these primitives in `host-app/src/hooks/infra/` (`useLatest`, `useEventCallback`, `useTauriEvent`, `useButtonEvent`, `usePlatform`, `useExternalDisplay`, `useGlobalHotkeys`, `useDisclosure`, `useTransientMessage`, `useAsyncAction`, `useNow`), with `useLatest` updating `.current` inside `useInsertionEffect`.
- **Consequences:** Eliminates render-time ref mutation and async `unlisten` unmount races; `eslint-plugin-react-hooks` requires `useLatest` refs in `useEffect`/`useCallback` dependency arrays.

### ADR-020: Strict `noUncheckedIndexedAccess` & Standardized `useAsyncAction` + `ToastProvider` Error Handling
- **Context:** Unchecked array/record indexing masked potential `undefined` dereferences, while async UI handlers previously swallowed failures with silent `.catch(() => {})` calls.
- **Decision:** Enable `"noUncheckedIndexedAccess": true` in `host-app/tsconfig.json` (typing `COLOR_PALETTE_PRESETS` in `host-app/src/data/palettes.ts` and `DEFAULT_MOVIES` in `host-app/src/data/defaultMovies.ts` as non-empty tuples `[T, ...T[]]`) and route user-visible async actions through `useAsyncAction` (`host-app/src/hooks/infra/useAsyncAction.ts`, which logs `console.error(errorMessage, err)` alongside `onError`) + `useToast().toast.error(t("error*"))` (`8` EN/RU `error*` keys in `host-app/src/i18n/*/common.ts`). Reserve silent `.catch(() => {})` strictly for annotated `// best-effort:` calls (`useSoundEffects.ts`, `useMacroGate.ts`).
- **Consequences:** Zero `as any` or `!` escapes (`G5_type_escape = 0`), consistent user-facing error toasts, and test harnesses mounting `ConnectionProvider`, `DevicesProvider`, `TeamsProvider`, or `GameSessionProvider` must include `ToastProvider` inside `I18nProvider`.

### ADR-021: Separate Distinct Team/Gameplay Palettes from Hardware Standby Lighting & Derive Suggested Team Color
- **Context:** Monochrome (`MONO_*`) and disabled (`"off"`) lighting presets keep physical standby LEDs uniform (`#18181b` or one repeated color), which previously collapsed `TeamForm`, `useSessionTeams`, `useRosterTemplates`, `ColorMatch`, and `Simon` to a single repeated swatch/color, while reducer-cached `newTeamColor` state went stale when `selectedPaletteId` changed in Settings.
- **Decision:** Separate hardware standby lighting (`getActivePalette` / `getActivePaletteColors` in `host-app/src/data/palettes.ts`) from distinct multi-color selection (`getDistinctPaletteColors` falling back to `COLOR_PALETTE_PRESETS[0].colors` / `VIBRANT_NEON` for `PALETTE_OFF_ID` or `< 2` distinct colors, paired with `pickNextUnusedTeamColor` enforcing `MIN_DISTINCT_RGB_DISTANCE = 110`). Read `selectedPaletteId` reactively via `useLightingSettings()` in `useTeamForm` (`host-app/src/components/TeamManager/useTeamForm.ts`) and derive `newTeamColor = state.manualNewTeamColor ?? suggestedNextColor` instead of syncing via reducer/effect.
- **Consequences:** Operators can run `MONO_*` or `"off"` button backlights without collapsing team color picking, `ColorMatch`, or `Simon`, and switching lighting palettes automatically updates the next suggested team color unless overridden by `manualNewTeamColor`.

### ADR-022: Dual Light & Dark Theme via Tailwind v4 `@custom-variant dark`, CSP-Safe `applyInitialTheme()`, and Projector Theme Sync
- **Context:** Quest Hub previously locked its UI to dark zinc (`body` in the `.dark` selector of `host-app/src/index.css`). Daytime venues and bright conference rooms need a high-contrast Light Theme across both operator and spectator (`?view=projector`) views without violating Tauri's strict CSP (`script-src 'self' tauri:` in `host-app/src-tauri/tauri.conf.json`, which forbids inline `<script>` theme bootstrap in `index.html`).
- **Decision:** Introduce `ThemeMode` (`Dark = "dark"`, `Light = "light"`) and `StorageKey.Theme` (`"quest_hub_theme"`) in `host-app/src/types/enums.ts`, backed by `ThemeProvider` / `useTheme` / `applyInitialTheme()` in `host-app/src/contexts/ThemeContext.tsx` (defaulting to `ThemeMode.Dark`, persisted via `usePersistentState` with `{ sync: true }`). Call `applyInitialTheme()` synchronously in `host-app/src/main.tsx` before `ReactDOM.createRoot(...)` to toggle `html.dark` and `data-theme`, and mount `ThemeProvider` at the root (`ThemeProvider` → `I18nProvider` → `ToastProvider` → `App`). Configure Tailwind v4 class/attribute dark mode via `@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));` in `host-app/src/index.css` with `:root` (`color-scheme: light`) vs. `.dark, :root[class~="dark"], [data-theme="dark"]` (`color-scheme: dark`), plus `--glass-bg`, `--glass-border`, `--scrollbar-thumb`, and `--scrollbar-thumb-hover`. Broadcast `theme?: ThemeMode` in `ProjectorSyncPayload` (`host-app/src/hooks/projector/syncChannel.ts`) so both desktop `BroadcastChannel` and iPadOS `WKWebView` projectors mirror theme toggles live.
- **Consequences:** Zero FOUC on launch under Tauri CSP without inline scripts; all components use semantic tokens (`bg-background`, `bg-card`, `text-foreground`, `border-border`) plus dual-theme accent utilities; `ProjectorApp.tsx` must guard against desktop `StorageEvent` vs. 100 ms throttled `BroadcastChannel` write-back races (see [`GOT-025`](gotchas.md)).

_Last curated: 2026-11-28 (ADR-022 Dual Light & Dark Theme & Projector Theme Sync)_
