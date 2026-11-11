# Mode 0 — Direct Emulation

> **Status:** Implemented · **Code:** `host-app/src/modes/simple/index.ts`, `host-app/src/components/modes/simple/`, `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/macros.rs` · **Related:** [02 Gameplay Mechanics](../02_gameplay_mechanics.md), [03 Serial Protocol](../03_serial_protocol.md)

## 1. Overview

**Direct Emulation** (`OperatingMode.Simple = 0`) turns wireless **Button Boxes** into low-latency OS hotkey controllers without round timers, scoring, or competitive lockouts. Hosts and streamers use it to trigger external software (Keynote, PowerPoint, OBS, Kahoot) from physical buzzers while audiences see real-time press flashes on the **Projector Screen**.

## 2. User Experience

- **Operator Console (iPad / Mac):** Renders `SimpleAdminControls` inside an amber-accented (`border-amber-500/30`) **Round Control Center** card with a `Zap` icon (`text-amber-400`) and a single **Reset Round** (`resetRound`) button. Navigation, palette pickers, and per-card **Hotkey Shortcut** / **Lock Macro** controls remain unlocked at all times (`onRoundActiveChange(false)`).
- **Spectator Projector:** `SimplePresenterView` displays a responsive 2/3/4-column grid (`grid-cols-2 md:grid-cols-3 lg:grid-cols-4`). Idle cards sit at `opacity-80` (`#1f1f23` badge); pressing a box scales its card (`scale-105`), illuminates the border and glow in `box.color`, pulses the `Zap` icon, and flips the label from `Idle` (`statusIdle`) to `PRESSED` (`statusPressed`) for `1000 ms`.
- **Hardware Feedback:** Switching into Mode 0 calls `reapplyStandbyColors()`, pushing the active **Global Color Palette** and **LED Animation Mode** (`SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]`). No Web Audio sound effect is triggered on press.

## 3. Rules & Behaviour

- **Always-Active State:** `SimpleAdminControls` reports `{ roundStatus: RoundStatus.Active }` to `ProjectorView` on mount and bypasses the standalone `useSimpleMode` hook.
- **Zero Auto-Lockout:** Pressing a button never locks it or any peer box. Repeated presses immediately re-fire the macro and restart the `1000 ms` visual flash timer (`resetTimersRef` in `useButtonBox.ts`).
- **OS Keystroke Dispatch:** On `BOX_ID:<id>:STATUS:PRESSED`, Rust `handle_serial_line` looks up `box_id` in `AppState.hotkeys`; if unmapped and `box_id <= 9`, it falls back to digit `"0"`–`"9"`. On macOS it verifies `AXIsProcessTrusted()` before invoking `trigger_macro` (`enigo`).
- **Manual Lock & Global Reset:** Toggling lock on a `DeviceCard` sends `LOCK:<id>` or `UNLOCK:<id>`. Clicking **Reset Round** invokes `clearAllPressedStates()`, clearing all `lastEvent` states to `BoxEventStatus.Idle`, setting `isLocked = false`, and sending `UNLOCK_ALL`.
- **Assignment & Naming:** `supportsTeamMode: false`, `supportsSoloMode: true`, `defaultFormat: GameFormat.Solo`, strategy `ButtonAssignmentMode.DirectEmulation` (`DIRECT_EMULATION`). `getButtonDisplayLabel` resolves custom names first, then `Button #N (<hotkey>)`, else `Button #N` (`SimplePresenterView` renders `box.name` directly).

```mermaid
stateDiagram-v2
    [*] --> Active: Mount SimpleAdminControls (reapplyStandbyColors)
    Active --> FlashPressed: BOX_ID boxId STATUS PRESSED -> trigger_macro
    FlashPressed --> Active: 1000 ms auto-reset (BoxEventStatus.Idle)
    Active --> BoxLocked: Host clicks Lock Macro (LOCK boxId)
    BoxLocked --> Active: Unlock Box (UNLOCK boxId) or Reset Round (UNLOCK_ALL)
```

## 4. Configuration & Persistence

| Parameter / Store | Default | Range / Values | Persistence Key / Location |
| :--- | :--- | :--- | :--- |
| Global Color Palette | `"VIBRANT_NEON"` | 8-color presets, `MONO_*`, `"off"` | `localStorage["quest_hub_selected_palette"]` |
| LED Animation Mode | `"BREATHING"` | `BREATHING`, `STILL`, `CIRCLE`, `RAINBOW`, `SPARKLE`, `PULSE` | `localStorage["quest_hub_selected_animation"]` |
| Hotkey Map | Digit `"1"`–`"9"` fallback | Key or modifier combo per `box_id` (`u8`) | Rust `AppState.hotkeys` (in-memory `HashMap<u8, String>`) |

## 5. Technical Architecture

| Layer | Module / Path | Responsibility |
| :--- | :--- | :--- |
| Operator UI | `host-app/src/components/modes/simple/admin-controls.tsx` | Amber `SimpleAdminControls`, forces `isRoundActive = false`, triggers `onResetPressed` |
| Projector UI | `host-app/src/components/modes/simple/presenter-view.tsx` | Responsive 2–4 column `SimplePresenterView` with `1000 ms` `PRESSED` glow |
| State & Hooks | `host-app/src/hooks/useButtonBox.ts`, `modes/config.ts` | `resetTimersRef` (`1000 ms`), `reapplyStandbyColors`, `clearAllPressedStates`, `toggleLock` |
| Native Rust | `host-app/src-tauri/src/serial.rs`, `src/macros.rs` | `AppState.hotkeys`, `AXIsProcessTrusted()`, `enigo` `trigger_macro`, `button-event` emit |
| Protocol (ASCII) | `host-app/src/services/serialReceiver.ts` | RX `BOX_ID:<id>:STATUS:PRESSED`; TX `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]`, `LOCK:<id>`, `UNLOCK:<id>`, `UNLOCK_ALL` |

- **Projector Sync (`GameStateSync`):** Broadcasts `{ roundStatus: RoundStatus.Active }` on mount while per-box `lastEvent` updates stream via `boxes`.
- **Test Mode Path:** Clicking `Click` on a mock card invokes `emulate_button_press` (`serial.rs`), routing through the exact same `handle_serial_line` parser as physical hardware.

## 6. Localization

| Key (`useI18n.ts`) | English (`en`) | Russian (`ru`) |
| :--- | :--- | :--- |
| `modeSimple` | Direct Emulation | Прямая эмуляция |
| `modeSimpleDesc` | Macros trigger instantly. No automatic lockout. | Макросы срабатывают сразу. Автоблокировки нет. |
| `macroAction` / `lockMacro` | Hotkey Shortcut / Lock Macro | Горячая клавиша / Заблокировать |
| `statusPressed` / `statusIdle` | PRESSED / Idle | НАЖАТО / Ожидание |
| `resetRound` | Reset Round | Сброс раунда |

## 7. Limitations & Edge Cases

- **Broken `set_hotkey` IPC & Ungated Macros ([TD-003](../../technical-debt.md)):** `useButtonBox.saveHotkey` invokes `"set_hotkey"` while Rust exposes `"update_hotkey_map"`, preventing custom hotkey persistence to Rust; additionally, `handle_serial_line` fires `enigo` keystrokes across all 11 modes instead of gating to `OperatingMode.Simple`.
- **Hardware Lock Forces Solid Red ([TD-001](../../technical-debt.md)):** Sending `LOCK:<id>` (`cmd = 2`) forces the physical button's WS2812 ring to solid red `(255,0,0)` instead of preserving standby RGB/animation.
- **iPadOS Sandbox:** `trigger_macro` is compiled as a no-op under `#[cfg(target_os = "ios")]`; on iPad, Mode 0 acts purely as a visual press monitor.
- **Orphaned Hook & Raw String Check:** `useSimpleMode` (`modes/simple/index.ts`) is exported but unused by `SimpleAdminControls`, and `SimplePresenterView` compares `box.lastEvent === "PRESSED"` as a raw string literal.

## 8. Acceptance Checklist

- [ ] Entering **Direct Emulation** keeps sidebar/settings unlocked and syncs `RoundStatus.Active` to **Projector Screen**.
- [ ] Switching back to **Direct Emulation** reapplies standby palette colors (`reapplyStandbyColors`) to connected boxes.
- [ ] Pressing an unlocked box (physical or **Test Mode**) highlights its operator and projector cards in `box.color` for `1000 ms` without locking any box.
- [ ] On macOS with **Accessibility Permissions** granted, pressing Box `1`–`9` synthesizes its mapped keystroke (or fallback digit).
- [ ] Clicking **Reset Round** clears all pressed indicators, unlocks manually locked boxes, and broadcasts `UNLOCK_ALL`.
