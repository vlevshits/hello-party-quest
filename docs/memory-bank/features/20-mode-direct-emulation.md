# Mode 0 — Direct Emulation — Implementation Memory

**Docs:** [EN](../../en/features/20-mode-direct-emulation.md) · [RU](../../en/features/20-mode-direct-emulation.md) ·
**Chapters:** [02](../../en/02_gameplay_mechanics.md), [03](../../en/03_serial_protocol.md) · **Status:** implemented

## 1. Summary

Direct Emulation (`OperatingMode.Simple = 0`, UI: "Direct Emulation" / "Прямая эмуляция") turns wireless button boxes into immediate OS hotkey controllers without round lockouts, scoring, or timers. Every unlocked button press triggers the mapped desktop keystroke in Rust (`enigo`) and flashes the button card on both the host and projector displays for `1000ms`. Notable code deviation: `SimpleAdminControls` mounts an always-active view directly and bypasses the standalone `useSimpleMode` hook.

## 2. Code Map

| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Native (Rust) | `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/macros.rs` | `AppState.hotkeys`, `update_hotkey_map`, `get_hotkey_map`, desktop `enigo` keystroke synthesis (no-op on iOS sandbox) |
| Mode logic | `host-app/src/modes/simple/index.ts`, `host-app/src/modes/config.ts` | `useSimpleMode` (defined and re-exported in `host-app/src/modes/index.ts`, but unused by UI), `MODE_CONFIGS[OperatingMode.Simple]`, `getButtonDisplayLabel` |
| Hooks / services | `host-app/src/hooks/useButtonBox.ts`, `host-app/src/services/serialReceiver.ts` | `clearAllPressedStates`, `lockMacro`, `unlockBox`, `unlockAll`, `reapplyStandbyColors`, `updateHotkey` |
| Components | `host-app/src/components/modes/simple/admin-controls.tsx`, `host-app/src/components/modes/simple/presenter-view.tsx`, `host-app/src/components/DeviceCard.tsx` | `SimpleAdminControls` (amber accent in `host-app/src/components/RoundControlCenter.tsx`), `SimplePresenterView`, per-card hotkey badge & lock toggle |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts` | `OperatingMode.Simple`, `RoundStatus.Active`, `GameFormat.Solo`, `BoxAssignmentStrategy.DirectEmulation` |
| i18n | `host-app/src/hooks/useI18n.ts` | `modeSimple`, `modeSimpleDesc`, `directEmulationActive`, `macrosTriggerInstantly`, `resetRound`, `locked`, `ready`, `standby` |
| Persistence | `localStorage` & Rust memory | `quest_hub_selected_palette`, `quest_hub_selected_animation` (`localStorage`); `AppState.hotkeys` in-memory `HashMap<u8, String>` synced from frontend |
| Tests | None yet | Manual / mock-box verification via Test Mode |

## 3. Key Flows

1. **Mode Entry & Always-Active Mount:**
   - Switching to `OperatingMode.Simple` via `useButtonBox.handleModeChange` (`host-app/src/hooks/useButtonBox.ts`) updates React state (`setMode(newMode)`) and calls `reapplyStandbyColors()` (sending per-box `SET_COLOR:<id>:<r>,<g>,<b>:<anim>` from `quest_hub_selected_palette` and `quest_hub_selected_animation`); it does **not** send any `MODE:0` (`SET_MODE`) command to hardware.
   - `SimpleAdminControls` runs a mount `useEffect` calling `onRoundActiveChange(false)` (keeps top settings/navigation unlocked) and `onGameStateChange({ roundStatus: RoundStatus.Active })` for projector sync.
2. **Press -> Macro -> Visual Flash:**
   - Hub emits `BOX:<id>:PRESSED` (or Test Mode calls `simulateBoxPress(boxId)`).
   - On desktop, `host-app/src-tauri/src/serial.rs` looks up `box_id` in `AppState.hotkeys` and fires the OS keystroke via `host-app/src-tauri/src/macros.rs` when the box is unlocked.
   - `host-app/src/hooks/useButtonBox.ts` sets `box.lastEvent = BoxEventStatus.Pressed` and schedules a `1000ms` timeout (mirrored in `host-app/src/App.tsx` for Test Mode) that resets `lastEvent` back to `BoxEventStatus.Idle` while preserving `lastTimestamp`.
   - `SimplePresenterView` highlights cards where `box.lastEvent === "PRESSED"` with a full-card `box.color` border/shadow glow, `scale-105`, and pulsing `Zap` icon.
3. **Manual Per-Box Lock & Global Reset:**
   - Host toggles individual macro lock on `DeviceCard` (`lockMacro(id)` -> `LOCK:<id>`, `unlockBox(id)` -> `UNLOCK:<id>`).
   - Clicking `resetRound` in `SimpleAdminControls` invokes `onResetPressed` (`clearAllPressedStates`), resetting all boxes to `lastEvent: Idle, isLocked: false` and broadcasting `UNLOCK_ALL`.

## 4. Invariants & Business Rules

- **Assignment Model:** `supportsTeamMode: false`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`, strategy `BoxAssignmentStrategy.DirectEmulation` for both solo and team slots in `MODE_CONFIGS`.
- **Display Naming (`getButtonDisplayLabel`):** Custom `box.name` wins if renamed (`!== "Button #<id>"`); otherwise renders `Button #<id> (<hotkey>)` when `box.hotkey` is set, or `Button #<id>`.
- **Zero Auto-Lockout:** Pressing a button never locks it or other buttons. Only manual host lock (`LOCK:<id>`) blocks macro execution and dims the projector card (`opacity-40 grayscale`).
- **Projector Grid:** `SimplePresenterView` renders a 2-column (`<= 2` boxes), 3-column (`<= 6` boxes), or 4-column (`> 6` boxes) grid; `ProjectorView` shows the global "Awaiting Device Connections" placeholder if `boxes.length === 0`.

## 5. Decisions

- **Always-Unlocked Navigation (`onRoundActiveChange(false)`):** Unlike competitive round modes, Direct Emulation keeps `roundStatus = RoundStatus.Active` for the projector while reporting `isRoundActive = false` to `App.tsx` so the host can freely edit hotkeys, palettes, and device settings without stopping a round.
- **Native Rust Hotkey Dispatch:** Keystrokes fire directly inside the Rust serial reader thread rather than waiting for React IPC round-trips, minimizing input latency on macOS/Windows/Linux while gracefully no-opping under the iOS sandbox.

## 6. Gotchas & Known Limitations

- **Orphaned `useSimpleMode` Hook:** `host-app/src/modes/simple/index.ts` defines `useSimpleMode` (`Idle | Active` FSM), and `host-app/src/modes/index.ts` exports it, but `SimpleAdminControls` does not call it. Editing `useSimpleMode` has zero runtime effect unless `SimpleAdminControls` is wired to it.
- **Raw String Comparison in Projector View:** `SimplePresenterView` checks `box.lastEvent === "PRESSED"` instead of `BoxEventStatus.Pressed`. Keep enum values aligned with `"PRESSED"`.
- **iOS Macro Sandbox:** OS-level keyboard emulation (`enigo`) is disabled on iPadOS (`#[cfg(target_os = "ios")]` no-op in `host-app/src-tauri/src/macros.rs`); Direct Emulation on iPad acts solely as a visual press monitor.

## 7. Extension Points

- **Per-Press Sound Toggle:** Direct Emulation currently plays no Web Audio SFX on press; optional per-button soundboard triggers can hook into `useButtonBox` when `operatingMode === OperatingMode.Simple`.
- **Persisted Hotkey Profiles:** Syncing `box.hotkey` presets into named profiles alongside `localStorage` settings would allow instant switching between presentation apps (Keynote, OBS, Kahoot).

_Last curated: 2026-11-11 (spec-writer memory notes sync)_
