# 04 — Device Registry, Backlight & Test Mode — Implementation Memory

**Docs:** [EN](../../en/features/04-device-registry-and-test-mode.md) · [RU](../../ru/features/04-device-registry-and-test-mode.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [05 Configuration](../../en/05_configuration.md) · [06 Troubleshooting](../../en/06_troubleshooting.md) · **Status:** implemented

## 1. Summary
Host-side device registry (`useButtonBox`), responsive 3-column Bento card grid (`DeviceGrid` / `DeviceCard`), global standby LED palette & animation synchronization, physical button probing (`PROBE` / `UNPROBE`), and hardware-free **Test Mode** (`isTestMode`) with 4 simulated button boxes. Newly discovered or reconnecting physical boxes automatically receive the active session's color palette and animation mode via `CONFIG_BOX`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Hooks / services | `host-app/src/hooks/useButtonBox.ts`, `host-app/src/hooks/devices/{useDeviceRegistry,deviceRegistryHelpers,useHotkeys,useStandbyLighting,useProbe}.ts`, `host-app/src/contexts/{DevicesContext,ConnectionContext}.tsx` | `useButtonBox` (`107`L facade) composing `useDeviceRegistry`, `deviceRegistryHelpers` (`createMockBoxes`), `useHotkeys`, `useStandbyLighting`, `useProbe`; `DevicesProvider` (layering `SettingsLightingProvider`, `useDevicesState`, `useDevicesActions`, `useBox`, `useBoxes`, `useBoxHotkey`, `useProbingBoxId`, `registerPhysicalPressInterceptor`); `ConnectionProvider` (`useConnectionState`, `useConnectionActions`) |
| Hooks / services | `host-app/src/services/serialReceiver.ts`, `host-app/src/data/palettes.ts` | `configBoxHex`, `setAnimationAll`, `probeBox`, `unprobe`, `emulateButtonPress`; `COLOR_PALETTE_PRESETS`, `normalizePaletteId`, `getColorForBoxIndex` |
| Native (Rust) | `host-app/src-tauri/src/serial.rs` | `emulate_button_press` (feeds `"BOX_ID:<id>:STATUS:PRESSED"` into `handle_serial_line`), `get_hotkey_map`, `update_hotkey_map` |
| Components | `host-app/src/components/DeviceGrid.tsx`, `host-app/src/components/DeviceCard.tsx` | Prop-free `DeviceGrid` (`resetDevices`, empty state, 3-col `Grid`); `React.memo`-wrapped `DeviceCard` taking `{ boxId, ordinal }` and subscribing via `useBox`, `useBoxTeam`, `useGameState` selectors |
| Components | `host-app/src/components/DeviceCard/device-card-header.tsx`, `host-app/src/components/DeviceCard/device-card-status.tsx`, `host-app/src/components/DeviceCard/device-card-config.tsx` | Ordinal badge (`#1..#N`), team selector or inline rename, two-step delete confirmation, lock/broadcast/timer readouts, `ColorPicker`, `KeybindingInput` |
| Components | `host-app/src/components/IpadToolbar.tsx`, `host-app/src/components/Settings/GeneralSettingsModal.tsx` | Top-bar `Test Mode` toggle (`FlaskConical`); `Backlight` tab for 9 palettes + `"off"` and 6 `ButtonAnimationMode` tiles |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/modes/types.ts`, `host-app/src/modes/config.ts` | `BoxEventStatus`, `ButtonAnimationMode`, `StorageKey.BoxCustomNames`, `ButtonBox` (`hasCustomName?: boolean`), `getButtonDisplayLabel` |
| i18n | `host-app/src/hooks/useI18n.ts` | `interactiveDevices`, `testMode`, `emulateClick`, `probeButton`, `probingActive`, `anim*`, `palette*` |
| Persistence | `localStorage` | `quest_hub_test_mode`, `quest_hub_selected_palette`, `quest_hub_selected_animation`, `quest_hub_box_custom_names` (`StorageKey.BoxCustomNames`) |
| Tests | `host-app/src/test/connectionDevicesContext.test.tsx`, `host-app/src/test/modeConfig.test.ts` | Unit tests for `ConnectionProvider`, `DevicesProvider`, `useBox`, `registerPhysicalPressInterceptor`, and `getButtonDisplayLabel` custom name handling |

## 3. Key Flows
1. **Dynamic Discovery & Session Sync (`useButtonBox.ts`)**:
   - When `serialReceiver.onButtonEvent` fires for a `box_id` not yet in `sessionSyncedBoxesRef`, `useButtonBox` computes `targetColor = getColorForBoxIndex(ordinalIndex, selectedPaletteId)` and `targetAnim = selectedAnimationMode`, sends `serialReceiver.configBoxHex(box_id, targetColor, targetAnim, isLocked)`, and appends/updates `ButtonBox` in `boxes[]`.
   - When `onSerialRx` sees `BOX_ID:<id>:CONNECTED` (box rebooted or woke after > 8 s), `useButtonBox` re-pushes `configBoxHex` so hardware LEDs match the active session.
2. **Test Mode & Emulated Presses (`App.tsx` + `useButtonBox.ts`)**:
   - Enabling `isTestMode` in `IpadToolbar` persists `quest_hub_test_mode = "true"` and populates 4 mock boxes (`id: 1..4`) via `createMockBoxes(4, selectedPaletteId)` whenever `boxes.length === 0`.
   - Clicking `"Click"` (`emulateClick`) on a `DeviceCard` calls `handleEmulateClick(boxId)` in `App.tsx`, which invokes Rust `emulate_button_press` (triggering real `button-event` listeners across `useButtonBox`, `useTeamManager` Buzz-to-Assign, and the active game mode hook) or falls back to pure-JS state + `soundEngine.playSfx(SoundEffectType.Buzzer)` in browser-only environments.
3. **Hardware Button Probing (`probeBox` / `unprobeBox`)**:
   - Calling `probeBox(boxId)` sets `probingBoxId`, sends `PROBE:<boxId>` (strobing the target box in white `CIRCLE` while blacking out/locking all others on the hub), and starts a `6000 ms` auto-restore timer that calls `unprobeBox()` (`UNPROBE`). Clicking the same button again cancels probing early.

## 4. Invariants & Business Rules
- **No synthetic offline polling**: Boxes stay online (`isOffline: false`) once discovered until `BoxEventStatus.Unregistered`, `resetAllDevices` (`RESET_ALL`), `serial-disconnected`, or explicit `toggleSimulatedDisconnect`.
- **Simple mode auto-idle**: In `OperatingMode.Simple` (`0`), a `PRESSED` badge on `DeviceCard` automatically resets back to `BoxEventStatus.Idle` after `1000 ms` (`resetTimersRef`).
- **Buzz-to-Assign priority**: If `onPhysicalPress(box_id)` (`teamManager.handleBoxPressedForAssignment`) returns `true` on `PRESSED`, `useButtonBox` returns early before mutating card press state.
- Disabling `isTestMode` does **not** automatically clear `boxes[]` if mock boxes were already created (`useEffect` only seeds when `isTestMode && prev.length === 0`); use `Reset Devices` (`resetAllDevices`) to clear them.
- **Box rename persistence & label spacing:** `renameBox` in `useButtonBox.ts` persists custom names to `StorageKey.BoxCustomNames` (`"quest_hub_box_custom_names"`) and sets `ButtonBox.hasCustomName = true`, so custom names (including those starting with `"Кнопка #"` or `"Button #"`) survive reloads and Test Mode resets. `getButtonDisplayLabel` (`modes/config.ts`) and `firstWin/presenter-view.tsx` format default labels as `${t("buttonBoxPrefix")}${ordinal}` without an extra space after `#`.

## 5. Decisions
- [ADR-008](../decisions.md#adr-008): Event-driven device presence without heartbeat-timeout false positives.
- [ADR-009](../decisions.md#adr-009): Hardware-free Test Mode routed through `emulate_button_press`.

## 6. Gotchas & Known Limitations
- **[GOT-001](../gotchas.md#got-001)**: `saveHotkey` in `useButtonBox.ts` invokes `"set_hotkey"` instead of `"update_hotkey_map"`, so custom hotkeys fail to save.
- **[GOT-009](../gotchas.md#got-009)**: The `"Identify Button"` (`probeButton`) button in `DeviceCard.tsx` is rendered inside `{isTestMode && onProbe && (...)}`, hiding physical probing unless Test Mode is toggled on.
- **[GOT-011](../gotchas.md#got-011)**: `DeviceCardStatus` calls `t("statusLocked")` instead of `t("locked")`.

## 7. Extension Points
- Move `{onProbe && (...)}` outside the `isTestMode` guard in `host-app/src/components/DeviceCard.tsx` (or gate on `isConnected || isTestMode`) so operators can probe real hardware boxes during live setup.
- Wire `toggleSimulatedDisconnect` from `useButtonBox` into `DeviceCard` if QA needs per-box offline simulation in the UI.

_Last curated: 2026-11-13 (Phase 5 UI-T-052 device hook decomposition)_
