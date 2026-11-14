# Game Mode Framework — Implementation Memory

**Docs:** [EN](../../en/features/06-game-mode-framework.md) · [RU](../../ru/features/06-game-mode-framework.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [02 Gameplay](../../en/02_gameplay_mechanics.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Plugin-style React architecture hosting 11 `OperatingMode` game modes (`0`–`10`). Each mode splits headless FSM/hardware/audio logic (`host-app/src/modes/<mode>/index.ts`), operator controls (`host-app/src/components/modes/<mode>/admin-controls.tsx` using `useModeBridge` + `ModeHeader` + optional `RoundActions`), and spectator rendering (`host-app/src/components/modes/<mode>/presenter-view.tsx`). Mode switching, active-round confirmation, `border`/`glow` accent styling, assignment mode resolution, lazy `Admin`/`Presenter` code-splitting, and namespaced `GameStateSync` (`v: 2`) projection are coordinated via `MODE_REGISTRY` (`host-app/src/modes/registry.ts`), `ModeSelector`, `RoundControlCenter`, `ProjectorView`, and `GameSessionContext`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | Executes LED/lock primitives (`UNLOCK_ALL`, `LOCK_OTHERS`, `SET_COLOR`, `PAUSE_ALL`, `RESUME_ALL`) |
| Native (Rust/Swift) | `host-app/src-tauri/src/serial.rs` | Emits `button-event` (`{ box_id, status }`) consumed simultaneously by `useButtonBox` and active mode hooks |
| Mode logic & registry | `host-app/src/modes/index.ts`, `host-app/src/modes/config.ts`, `host-app/src/modes/registry.ts`, `host-app/src/modes/types.ts`, `host-app/src/modes/*/index.ts` | Barrel re-exports, `MODE_METADATA_CONFIG` (with `border`/`glow`), `MODE_REGISTRY` (`ModeDefinition`, `ModeAdminProps`, lazy `Admin`/`Presenter`, `selectProjectorSlice`), `getAssignmentMode`, `getButtonDisplayLabel`, `CommonGameStateSync`, per-mode `*SyncState`, `GameStateSync` (`v: 2`), `ProjectorSnapshot`, 11 `use<Mode>Mode` hooks |
| Hooks / services | `host-app/src/hooks/useButtonBox.ts`, `host-app/src/hooks/session/{useStageTurnRecorder,useModeSwitch,useMasterPause,useMacroGate}.ts`, `host-app/src/contexts/GameSessionContext.tsx`, `host-app/src/services/serialReceiver.ts`, `host-app/src/services/soundEngine.ts` | Global `mode` state, `useStageTurnRecorder` (shared-rotation turn scoring), `useModeSwitch` (`restoreStandby` + standby/team colors), `useMasterPause` (`pauseAll`/`resumeAll`), `useMacroGate`, `GameStateStore` (`v: 2`, merges `common`), hardware command facade, `playSfx` / `playSimonTone` |
| Components | `host-app/src/components/ModeSelector.tsx`, `host-app/src/components/RoundControlCenter.tsx`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/ProjectorView.tsx`, `host-app/src/components/modes/shared/{index.ts,use-mode-bridge.ts,mode-header.tsx,round-actions.tsx}`, `host-app/src/components/modes/*` | Collapsible Bento mode picker, thin `RoundControlCenter` (`82` lines) & `ProjectorView` (`137` lines) dispatching via `MODE_REGISTRY`, shared mode kit (`useModeBridge` with `shallowEqualSync`, `ModeHeader` enforcing uniform `min-h-11` height, `RoundActions`) |
| Enums / types | `host-app/src/types/enums.ts` | `OperatingMode` (`0`..`10`), `RoundStatus`, `BoxEventStatus`, `RoundResult`, `SimonPhase`, `FastestFingerPhase`, `GuessMovieStatus`, `GuessPictureStatus` |
| i18n | `host-app/src/hooks/useI18n.ts` | `mode*`, `roundControl`, `startRound`, `resetRound`, `status*`, `confirmModeChange*`, `availableModes` |
| Persistence | `localStorage` / `IndexedDB` | Global `mode` is ephemeral (defaults to `OperatingMode.Simple` on launch); only `GuessMovie` and `GuessPicture` persist media libraries |
| Tests | `host-app/src/test/{modeConfig.test.ts,modeRegistry.test.ts,modeShared.test.tsx}` | Metadata, lazy registry & `selectProjectorSlice`, `useModeBridge` (`shallowEqualSync`), `ModeHeader`, and `RoundActions` unit tests |

## 3. Key Flows

### 3.1. Mode Selection & Active-Round Guard
1. Operator clicks a `BentoItem` in `host-app/src/components/ModeSelector.tsx` → `onSelectMode(targetMode)`.
2. If `isGameActive` is `true` (reported upward from the mounted `AdminControls` via `onRoundActiveChange`), `ModeSelector` stores `pendingMode` and opens confirmation `Modal` (`confirmModeChangeTitle`).
3. On confirm (or immediately when idle), `ModeSelector` invokes `switchMode(newMode)` (`host-app/src/hooks/session/useModeSwitch.ts`).
4. `useModeSwitch` sets `setRoundActive(false)`, clears `gameState` and `stageTurnResults`, updates `mode` (`setMode(newMode)`), calls `serialReceiver.restoreStandby()` + `reapplyStandbyColors()` + `clearAllPressedStates()`, and if the new `assignmentMode` is `DedicatedPerTeam`, pushes assigned team hex colors to each bound box via `serialReceiver.setHexColor`.
5. When `isGameActive` transitions to `true`, `ModeSelector` auto-collapses into a compact active-mode pill.

### 3.2. Mode Lifecycle & Press Routing
1. `RoundControlCenter` (`host-app/src/components/RoundControlCenter.tsx`, `82` lines) calls `useStageTurnRecorder()` and mounts **only** the active mode's lazy `Admin` component via `MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple]` inside `ErrorBoundary` + `Suspense`, which in turn mounts `use<X>Mode({ boxes, ... })`. Unmounting a mode cleans up its timers and `serialReceiver.onButtonEvent` listener.
2. When a button press arrives (`button-event` Tauri IPC event, emitted either by hardware RX or `emulate_button_press` in Test Mode):
   - `useButtonBox`'s listener runs `onPhysicalPress` first (consuming the event if Buzz-to-Assign is armed) and updates `boxes` telemetry (`lastEvent`, `isLocked`, `lastEventTime`).
   - Simultaneously, the mounted `use<X>Mode` hook's own `serialReceiver.onButtonEvent` listener evaluates its FSM (`RoundStatus`), triggers `soundEngine.playSfx(...)`, and dispatches LED/lock commands via `serialReceiver`.
3. `AdminControls` uses `useModeBridge` (`shallowEqualSync` 1-level nested check) to push `CommonGameStateSync` + per-mode `*SyncState` slices and `isRoundActive` into `GameSessionContext` (`GameStateStore` merges `common` and stamps `v: 2`), driving `DeviceGrid` (`useGameState`), `useStageTurnRecorder`, and `ProjectorSyncBridge` → `ProjectorView` (`Presenter` + `selectProjectorSlice(snapshot)`).

### 3.3. Master Pause Override
1. Operator presses `Space` (outside inputs) or clicks Pause in `IpadToolbar` (`Escape` also resumes when paused) → `useMasterPause.toggleMasterPause()` (`host-app/src/hooks/session/useMasterPause.ts`).
2. Sends `PAUSE_ALL` / `RESUME_ALL` to firmware via `serialReceiver` and sets `isMasterPaused` in `GameSessionContext` / `ProjectorSyncPayload`, displaying a full-screen blur overlay on `ProjectorView`.

## 4. Invariants & Business Rules
- **11 canonical modes (`OperatingMode` enum indices `0`–`10`):**
  `0 Simple`, `1 FirstWin`, `2 PressAll`, `3 ColorMatch`, `4 Simon`, `5 HotPotato`, `6 FastestFinger`, `7 WhackMole`, `8 Elimination`, `9 GuessMovie`, `10 GuessPicture`.
- **Strict 3-file mode boundary:** Headless hook in `host-app/src/modes/<slug>/index.ts` (zero JSX), operator UI in `host-app/src/components/modes/<slug>/admin-controls.tsx` (exports `AdminControls`), spectator UI in `host-app/src/components/modes/<slug>/presenter-view.tsx` (exports `PresenterView`).
- **Zero-box warning:** `RoundControlCenter` renders `connectDevicesToStart` warning whenever `boxes.length === 0 && mode !== OperatingMode.Simple`; `ProjectorView` renders the `awaitingConnections` empty state for all modes except `GuessMovie` and `GuessPicture` when `boxes.length === 0`.
- **Mode accent palette:** Every mode has a dedicated Tailwind hue across `ModeSelector`, `RoundControlCenter`, and `ProjectorHeader`: Amber (`Simple`), Green (`FirstWin`), Sky (`PressAll`), Pink (`ColorMatch`), Violet (`Simon`), Orange (`HotPotato`), Yellow (`FastestFinger`), Emerald (`WhackMole`), Red (`Elimination`), Rose (`GuessMovie`), Cyan (`GuessPicture`).

## 5. Decisions
- **Lazy `MODE_REGISTRY` (`ADR-017`, extends `ADR-011`):** Keeping `use<X>Mode` inside each mode's lazy `Admin` component guarantees only one mode subscribes to `serialReceiver.onButtonEvent` and runs intervals at any moment, while Vite splits `11` `admin-controls` chunks and `11` `presenter-view` chunks so `ProjectorApp` never bundles operator controls or `defaultMovies` (see [`decisions.md`](../decisions.md#adr-017-lazy-mode_registry-with-adminpresenter-pairs-extends-adr-011)).
- **Versioned, namespaced `GameStateSync` `v: 2` (`ADR-016`):** Cross-window state uses `CommonGameStateSync` plus per-mode `*SyncState` slices stamped with `v: 2` (`host-app/src/modes/types.ts`), sliced per mode via `selectProjectorSlice` (see [`decisions.md`](../decisions.md#adr-016-versioned-per-mode-namespaced-gamestatesync-v-2-over-broadcastchannelwebkit-bridge)).

## 6. Gotchas & Known Limitations
- **Buzz-to-Assign does NOT block active mode listeners:** `useButtonBox` and `use<X>Mode` register independent `listen("button-event")` handlers on Tauri's event bus. Returning `true` from `onPhysicalPress` in `useButtonBox` only skips `useButtonBox`'s state update; if a round is currently `Active`, the mode hook's own `onButtonEvent` listener still receives the `PRESSED` event (see [`gotchas.md`](../gotchas.md)).
- **Browser-only fallback in `emulateClick` bypasses mode hooks:** When `serialReceiver.emulateButtonPress` fails (e.g. pure Vite browser preview outside Tauri), the fallback in `host-app/src/hooks/useButtonBox.ts` / `useDeviceRegistry.ts` mutates `boxes` directly without emitting `button-event`, so mode hooks subscribed to `serialReceiver.onButtonEvent` never see the press.
- **Master Pause does not freeze JS timers:** `toggleMasterPause` sends hardware `PAUSE_ALL`/`RESUME_ALL` and shows the projector overlay, but client-side `setInterval`/`setTimeout` timers inside mode hooks (`WhackMole`, `FastestFinger`, `FirstWin`, `GuessMovie`, `GuessPicture`) keep ticking unless paused by the mode itself.
- **Selective `teamManager` plumbing:** `RoundControlCenter` only passes `teamManager` to `GuessMovieControls` and `GuessPictureControls`; the other 9 modes have no direct reference to `teamManager`.

## 7. Extension Points
- **Adding a new game mode (`OperatingMode` index `N` → feature `20+N`):**
  1. Add enum member `N` in `host-app/src/types/enums.ts` (`OperatingMode`) and re-export via `host-app/src/modes/types.ts`.
  2. Register metadata, `(Solo, Team)` assignment strategy, and `border`/`glow` accent styles in `host-app/src/modes/config.ts` (`MODE_METADATA_CONFIG`).
  3. Create `host-app/src/modes/<slug>/index.ts` and export from `host-app/src/modes/index.ts`.
  4. Create `admin-controls.tsx` (using `useModeBridge`, `ModeHeader`, and optionally `RoundActions` from `host-app/src/components/modes/shared/`) and `presenter-view.tsx` under `host-app/src/components/modes/<slug>/`.
  5. Add a `*SyncState` slice on `GameStateSync` (`host-app/src/modes/types.ts`), register the `MODE_REGISTRY` entry (`Admin`, `Presenter`, `selectProjectorSlice`) in `host-app/src/modes/registry.ts`, and add EN/RU keys in `host-app/src/hooks/useI18n.ts`.

_Last curated: 2026-11-14 (ModeHeader min-h-11 & useModeSwitch/useMasterPause context sync)_
