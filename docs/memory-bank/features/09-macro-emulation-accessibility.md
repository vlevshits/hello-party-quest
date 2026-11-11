# Macro Emulation & Accessibility — Implementation Memory

**Docs:** [EN](../../en/features/09-macro-emulation-accessibility.md) · [RU](../../ru/features/09-macro-emulation-accessibility.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [04 Setup & Build](../../en/04_setup_and_build.md) · [06 Troubleshooting](../../en/06_troubleshooting.md) · **Status:** partial

## 1. Summary
Desktop OS keystroke emulation in the Tauri Rust backend that turns physical button box presses (and Test Mode emulated presses) into synthetic keyboard shortcuts (`enigo`) for third-party presentation or quiz software (e.g., PowerPoint, Keynote, Kahoot, OBS). Includes macOS `AXIsProcessTrusted()` preflight checks and a polling React warning banner (`AccessibilityPermissionBanner`) with a direct deep link to System Settings. Marked `partial` because custom hotkey persistence from React calls an unregistered Tauri command name (`set_hotkey` vs `update_hotkey_map`), arrow keys recorded by `KeybindingInput` do not match Rust parser tokens, and Rust fires macros across all `OperatingMode` values rather than gating on `OperatingMode.Simple`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | Emits standard `PRESSED:<box_id>` / `BOX:<id>:PRESS` lines over USB Serial or BLE NUS |
| Native (Rust — macro engine) | `host-app/src-tauri/src/macros.rs` | `trigger_macro` (`#[cfg(not(target_os = "ios"))]`, no-op stub on iOS), `char_to_key` (Carbon `Key::Raw` map on macOS), `parse_special_key` |
| Native (Rust — state & IPC) | `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/lib.rs` | `AppState.hotkeys` (`Arc<Mutex<HashMap<u8, String>>>`), `handle_serial_line`, `update_hotkey_map`, `get_hotkey_map`, `has_accessibility_permission`, `open_accessibility_settings` |
| Hooks / services | `host-app/src/hooks/useAccessibilityPermission.ts`, `host-app/src/hooks/useButtonBox.ts` | `useAccessibilityPermission` (3 s poll + deep-link opener), `hotkeys`, `loadHotkeys`, `saveHotkey` |
| Components | `host-app/src/components/AccessibilityPermissionBanner.tsx`, `host-app/src/components/DeviceCard.tsx`, `host-app/src/components/DeviceCard/device-card-config.tsx`, `host-app/src/components/ui/input/keybinding-input.tsx` | Top warning banner on macOS; per-box `KeybindingInput` capture inside `DeviceCardConfig` |
| Enums / types | `host-app/src/types/enums.ts` | `OperatingMode.Simple` (`0`), `ButtonAssignmentMode.DirectEmulation` |
| i18n | `host-app/src/hooks/useI18n.ts` | `accessibilityTitle`, `accessibilityDesc`, `grantPermission`, `macroAction`, `pressHotkey`, `recordKey` |
| Persistence | Ephemeral (`AppState.hotkeys` in Rust RAM) | Not persisted to `localStorage` or disk; resets on Tauri process restart |
| Tests | — | None yet |

## 3. Key Flows

### 3.1. Incoming Press to OS Keystroke Dispatch
1. USB Serial reader thread, desktop BLE `btleplug` notification task, iOS BLE `push_ios_ble_rx`, or `emulate_button_press` passes a line into `handle_serial_line` in `host-app/src-tauri/src/serial.rs`.
2. When `parse_pressed_box_id` extracts `box_id`, Rust emits the `button-event` (`event_type: "PRESSED"`) to WebViews first, then looks up `box_id` in `AppState.hotkeys`.
3. If no custom binding exists (or the stored string is empty) and `box_id <= 9`, `final_macro` falls back to the digit string `"0"`–`"9"`. Boxes `>= 10` without a custom binding produce an empty string and skip emulation.
4. Before invoking `macros::trigger_macro(&final_macro)`, `handle_serial_line` checks `has_accessibility_permission()`. When trusted, `trigger_macro` runs inside `std::panic::catch_unwind` to isolate any platform input panic from taking down the serial/BLE background loop; when untrusted on macOS, it skips `enigo` and emits an `ERROR:` notice on `serial-rx`.

### 3.2. Modifier Chord & Key Token Parsing
1. `trigger_macro(macro_str)` splits `macro_str` on `'+'`, separating modifier tokens (`ctrl`/`control`, `shift`, `alt`/`option`, `meta`/`cmd`/`command`/`super`/`win`) from regular key tokens.
2. Modifiers are pressed down via `enigo.key_down(mod_key)`, each target key is tapped via `parse_special_key` (`space`, `enter`/`return`, `tab`, `backspace`, `escape`/`esc`, `up`/`uparrow`, `down`/`downarrow`, `left`/`leftarrow`, `right`/`rightarrow`, `f1`–`f12`) or single-character `char_to_key(c)`, and modifiers are released in reverse order via `enigo.key_up(mod_key)`.

### 3.3. macOS Accessibility Permission Polling
1. On macOS, `has_accessibility_permission` calls `AXIsProcessTrusted()` linked directly from `ApplicationServices.framework` (returning `true` unconditionally on Windows, Linux, and iOS).
2. `useAccessibilityPermission` in `host-app/src/hooks/useAccessibilityPermission.ts` invokes `has_accessibility_permission` on mount and every `3000 ms` via `setInterval` so granting permission in System Settings dismisses `AccessibilityPermissionBanner` automatically without restarting the app.
3. Clicking **Open Settings** invokes `open_accessibility_settings`, which runs `open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"`.

## 4. Invariants & Business Rules
- **Never call `enigo` without `AXIsProcessTrusted()` on macOS:** Calling `CGEvent` / TSM layout APIs in an untrusted process or off the main thread can trigger fatal `SIGTRAP` / `EXC_BREAKPOINT` crashes; both the permission guard and Carbon raw keycodes must remain intact.
- **iOS compile-time isolation:** `enigo` is excluded on iOS (`#[cfg(not(target_os = "ios"))]`); `trigger_macro` compiles to a no-op stub and `has_accessibility_permission` returns `true` so `AccessibilityPermissionBanner` never renders on iPadOS.
- **Zero-to-nine default bindings:** Unconfigured boxes `0`–`9` always default to digit keys `"0"`–`"9"` in Rust unless explicitly overridden.

## 5. Decisions
- **Carbon virtual keycodes (`Key::Raw`) on macOS instead of `Key::Layout`:** `enigo`'s `Key::Layout(char)` queries macOS Text Services Manager (`TISCopyCurrentKeyboardInputSource`) from the background serial/BLE worker thread, crashing with `EXC_BREAKPOINT` (`SIGTRAP`). `char_to_key` in `host-app/src-tauri/src/macros.rs` maps `[a-z0-9]` directly to hardware-independent Carbon virtual keycodes (`0x00`..`0x1D`) and only falls back to `Key::Layout` for unmapped punctuation (see [`decisions.md`](../decisions.md)).
- **`catch_unwind` wrapper around `trigger_macro`:** Keeps the serial/BLE reader loop alive even if the OS window server rejects synthetic input.

## 6. Gotchas & Known Limitations
- **Broken `saveHotkey` Tauri command name:** `saveHotkey` in `host-app/src/hooks/useButtonBox.ts` calls `invoke("set_hotkey", { boxId, hotkey })`, whereas the Rust command registered in `host-app/src-tauri/src/lib.rs` and `host-app/src-tauri/src/serial.rs` is `update_hotkey_map(state, box_id, hotkey)`. Editing a hotkey in `DeviceCardConfig` logs `Failed to save hotkey:` and never updates Rust `AppState.hotkeys` (see [`gotchas.md`](../gotchas.md)).
- **Macros fire in ALL game modes (including Test Mode):** Rust `AppState` has no awareness of `OperatingMode`. Every `PRESSED` packet—and every `emulate_button_press` click—types digits `"1"`–`"9"` into the active foreground window even during `FirstWin`, `WhackMole`, or `Simon`.
- **Arrow key token mismatch:** `KeybindingInput` (`host-app/src/components/ui/input/keybinding-input.tsx`) records DOM `e.key.toUpperCase()`, producing `"ARROWUP"`, `"ARROWDOWN"`, `"ARROWLEFT"`, `"ARROWRIGHT"`, while `parse_special_key` in `host-app/src-tauri/src/macros.rs` only matches `"up"` / `"uparrow"` (etc.), silently dropping arrow keys.
- **Ephemeral hotkey storage & always-visible input:** `AppState.hotkeys` is an in-memory `HashMap` lost on app restart, and `DeviceCard` renders `DeviceCardConfig` (`KeybindingInput`) in all 11 modes rather than scoping it to `OperatingMode.Simple`.

## 7. Extension Points
- **Fix IPC wiring & persist hotkeys:** Point `saveHotkey` at `update_hotkey_map`, persist custom bindings in `localStorage` (hydrating Rust on startup), and add `"arrowup"`/`"arrowdown"`/`"arrowleft"`/`"arrowright"` + `"delete"`/`"pageup"`/`"pagedown"` to `parse_special_key`.
- **Gate macro execution by mode:** Sync `macro_enabled: AtomicBool` (`currentMode === OperatingMode.Simple && !isMasterPaused`) from React to Rust so quiz/arcade modes stop emitting stray OS keystrokes.

_Last curated: 2026-11-11 (memory bank bootstrap)_
