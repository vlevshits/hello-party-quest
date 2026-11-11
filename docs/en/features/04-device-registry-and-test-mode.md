# Device Registry & Test Mode

> **Status:** Implemented · **Code:** `host-app/src/hooks/useButtonBox.ts`, `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/DeviceCard.tsx`, `host-app/src/data/palettes.ts` · **Related:** [01 Architecture](../01_architecture.md), [05 Configuration](../05_configuration.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Manages the live host-side inventory of wireless Button Boxes (`boxes: ButtonBox[]`), renders the responsive 3-column Bento `DeviceGrid` of interactive `DeviceCard` tiles, synchronizes global WS2812 color palettes and animations to newly discovered or reconnecting hardware, supports physical 6-second identification strobing (`PROBE`), and provides a hardware-free **Test Mode** (`isTestMode`) with 4 simulated boxes.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - **Empty State:** When `boxes.length === 0`, displays an awaiting-connections prompt instructing players to press any physical button to pair over the air (or toggle Test Mode).
  - **Device Cards (`DeviceCard`):** Each card displays an ordinal badge (`#1..#N`), hardware ID, inline rename or team selector, lock/unlock toggle, `IDLE` / `PRESSED` / `LOCKED` / `DISQUALIFIED` status badge, last broadcast timestamp or reaction split, per-box `ColorPicker`, and `KeybindingInput`.
  - **Test Mode (`IpadToolbar`):** Toggling the flask icon (`Test Mode`) seeds 4 virtual boxes (`Button #1`–`Button #4`) and reveals `Click` (`emulateClick`) and `Identify Button` (`probeButton`) controls on every card.
- **Spectator Projector:** Mirrors the live `boxes` array (colors, lock badges, winner highlights, and reaction times) via `useProjectorSync`.
- **Hardware Feedback:** Discovering or reconnecting a box pushes `CONFIG_BOX:<id>:<r>,<g>,<b>:<anim>[:<lock>]`; triggering `Identify Button` sends `PROBE:<id>` (white `CIRCLE` on target, blackout/lock on others) for `6000 ms`.

## 3. Rules & Behaviour
- **Event-Driven Presence (No Timeout Polling):** Once discovered via `button-event` or `LIST_DEVICES`, a box remains online (`isOffline: false`) until explicitly unregistered (`UNREGISTER:<id>`), cleared via `Reset Devices` (`RESET_ALL`), disconnected (`serial-disconnected`), or toggled via `toggleSimulatedDisconnect`.
- **Automatic Session Sync:**
  - First sighting in a session (`sessionSyncedBoxesRef`) computes `getColorForBoxIndex(ordinalIndex, selectedPaletteId)` and pushes `serialReceiver.configBoxHex(box_id, color, selectedAnimationMode, isLocked)`.
  - Receiving `BOX_ID:<id>:CONNECTED` (box rebooted or woke after `> 8 s`) re-pushes the current session color, animation, and lock state automatically.
- **Simple Mode Auto-Idle:** In `OperatingMode.Simple` (`0`), a `PRESSED` status on `DeviceCard` automatically reverts to `BoxEventStatus.Idle` after `1000 ms`.
- **Buzz-to-Assign Priority:** When `teamManager.handleBoxPressedForAssignment(boxId)` is armed, `useButtonBox` intercepts the press before mutating card press state.
- **Test Mode Press Routing:** Clicking `Click` invokes Rust `emulate_button_press(boxId)`, feeding `"BOX_ID:<id>:STATUS:PRESSED"` through `serial::handle_serial_line` so all Tauri `button-event` listeners (modes, Buzz-to-Assign, sound cues) execute identically to real hardware; in pure browser previews outside Tauri, a JS fallback updates card state and plays `SoundEffectType.Buzzer`.

## 4. Configuration & Persistence
| Key | Storage | Values / Default | Notes |
| :--- | :--- | :--- | :--- |
| `quest_hub_test_mode` | `localStorage` | `"true" \| "false"` (`"false"`) | Seeds 4 mock boxes when `boxes.length === 0`; use `Reset Devices` to clear seeded mocks after disabling. |
| `quest_hub_selected_palette` | `localStorage` | `"VIBRANT_NEON"` (default), `"HIGH_CONTRAST"`, `"RETRO_ARCADE"`, `"MONO_*"`, `"off"` | 10 presets in `COLOR_PALETTE_PRESETS` (`src/data/palettes.ts`). |
| `quest_hub_selected_animation` | `localStorage` | `ButtonAnimationMode` (`"BREATHING"` default) | `"BREATHING"`, `"STILL"`, `"CIRCLE"`, `"RAINBOW"`, `"SPARKLE"`, `"PULSE"`. |

## 5. Technical Architecture
```mermaid
flowchart TD
  Toolbar["IpadToolbar (Test Mode Toggle)"] -->|"isTestMode = true"| Seed["createMockBoxes(4)"]
  CardClick["DeviceCard 'Click'"] -->|"emulate_button_press"| Line["serial::handle_serial_line"]
  HubRx["USB / BLE RX"] --> Line
  Line -->|"button-event"| Hook["useButtonBox()"]
  Hook -->|"First seen / CONNECTED"| Sync["serialReceiver.configBoxHex()"]
  Hook -->|"boxes[]"| Grid["DeviceGrid & ProjectorView"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `interactiveDevices`, `activeNodes`, `awaitingConnections`, `noBoxesRegistered`, `resetDevices`, `testMode`, `emulateClick`, `probeButton`, `probingActive`, `boxHardwareId`, `idleColor`, `palette*`, `anim*`.

## 7. Limitations & Edge Cases
- **`Identify Button` Hidden Outside Test Mode ([TD-013](../../technical-debt.md)):** `DeviceCard.tsx` currently renders the `probeButton` action inside `{isTestMode && onProbe && (...)}`, hiding physical `PROBE:<id>` strobing unless Test Mode is toggled on.
- **Broken Hotkey Save IPC ([TD-003](../../technical-debt.md)):** `useButtonBox.saveHotkey` invokes `"set_hotkey"` instead of `"update_hotkey_map"`, preventing custom per-card hotkeys from saving.
- **Missing Lock Status Key ([TD-013](../../technical-debt.md)):** `device-card-status.tsx` calls `t("statusLocked")` instead of `t("locked")`, and custom inline box names (`renameBox`) are stored only in session RAM.

## 8. Acceptance Checklist
- [ ] Enabling `Test Mode` with no connected hardware populates 4 colored mock boxes (`#1`–`#4`) immediately.
- [ ] Clicking `Click` on a mock box triggers full gameplay progression across Buzzer Duel, Fastest Finger, Whack-a-Mole, and Trivia modes.
- [ ] Connecting a physical box automatically configures its WS2812 ring to match `selectedPaletteId` and `selectedAnimationMode`.
- [ ] Triggering `probeBox(id)` sends `PROBE:<id>` and automatically sends `UNPROBE` after `6000 ms` (or immediately on second click).
