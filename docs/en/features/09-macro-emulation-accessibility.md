# Macro Emulation & Accessibility

> **Status:** Partial · **Code:** `host-app/src-tauri/src/macros.rs`, `host-app/src-tauri/src/serial.rs`, `host-app/src/hooks/useAccessibilityPermission.ts`, `host-app/src/components/AccessibilityPermissionBanner.tsx` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Desktop OS keyboard shortcut synthesis (`enigo`) in the Tauri Rust backend that translates wireless Button Box `PRESSED` events into native keystrokes for external quiz, presentation, or broadcast apps (PowerPoint, Keynote, OBS, Kahoot), paired with macOS `AXIsProcessTrusted()` permission preflight polling. Marked `Partial` due to open IPC/mode-gating defects tracked under [TD-003](../../technical-debt.md).

## 2. User Experience
- **Operator Console (Mac vs iPad):**
  - **macOS Warning Banner (`AccessibilityPermissionBanner`):** When macOS Accessibility trust is missing, a prominent top warning banner explains that macro emulation is paused and provides a **Grant Permission** button opening `System Settings -> Privacy & Security -> Accessibility`. Once granted, polling (`3000 ms`) dismisses the banner automatically without restarting the app.
  - **Per-Card Hotkey Input (`DeviceCardConfig`):** Each `DeviceCard` includes a `KeybindingInput` recorder displaying the bound shortcut (or default digit).
  - **iPadOS Behavior:** Sandboxed iOS apps cannot inject system-wide keystrokes; `trigger_macro` compiles to a no-op stub and `has_accessibility_permission` returns `true` so the warning banner never appears on iPad.
- **Spectator Projector:** Unaffected; keystrokes target the focused desktop application on the host Mac.
- **Hardware Feedback:** Standard `PRESSED` → hub ACK flash on the Button Box; if macOS Accessibility trust is missing, Rust logs an `ERROR:` notice to the `Live Serial Console`.

## 3. Rules & Behaviour
- **Default Digit Fallback:** When `box_id` (`0`–`9`) has no custom entry in `AppState.hotkeys`, `serial::handle_serial_line` defaults `final_macro` to `"0"`–`"9"`. Boxes `>= 10` without a custom binding emit no keystroke.
- **Modifier Chord & Special Key Parsing (`macros::trigger_macro`):**
  - Splits `macro_str` on `'+'`, presses modifiers down (`ctrl`/`control`, `shift`, `alt`/`option`, `meta`/`cmd`/`command`/`super`/`win`), taps target keys (`space`, `enter`/`return`, `tab`, `backspace`, `escape`/`esc`, `up`/`uparrow`, `down`/`downarrow`, `left`/`leftarrow`, `right`/`rightarrow`, `f1`–`f12`, or single ASCII `[a-z0-9]`), and releases modifiers in reverse order.
- **macOS Thread & Crash Safety:**
  - `handle_serial_line` checks `has_accessibility_permission()` (`AXIsProcessTrusted()`) before calling `trigger_macro` and wraps execution in `std::panic::catch_unwind`.
  - `char_to_key` maps `[a-z0-9]` directly to macOS Carbon virtual keycodes (`Key::Raw(0x00..0x1D)`) rather than `Key::Layout`, avoiding background-thread `TISCopyCurrentKeyboardInputSource` `SIGTRAP` crashes.

## 4. Configuration & Persistence
| State / Timer | Location | Value / Default | Persistence |
| :--- | :--- | :--- | :--- |
| `AppState.hotkeys` | `src-tauri/src/serial.rs` | `HashMap<u8, String>` (fallback `"0"`–`"9"` for IDs `0..9`) | Ephemeral Rust RAM (resets on app quit). |
| Permission Poll Interval | `useAccessibilityPermission.ts` | `3000 ms` `setInterval` | Queries `invoke("has_accessibility_permission")`. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Press["BOX_ID:<id>:STATUS:PRESSED"] --> Handler["serial::handle_serial_line"]
  Handler -->|"emit('button-event')"| UI["React UI & Game Modes"]
  Handler -->|"has_accessibility_permission()"| Guard{"AXIsProcessTrusted?"}
  Guard -->|"true (macOS/Win/Linux)"| Enigo["catch_unwind -> macros::trigger_macro (Carbon Key::Raw)"]
  Guard -->|"false (macOS)"| Log["emit('serial-rx', 'ERROR: Accessibility...')"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `accessibilityTitle`, `accessibilityDesc`, `grantPermission`, `macroAction`, `pressHotkey`, `recordKey`, `save`.

## 7. Limitations & Edge Cases
- **Broken `set_hotkey` IPC & Ungated Keystrokes Across All Modes ([TD-003](../../technical-debt.md)):**
  1. `useButtonBox.saveHotkey` calls `invoke("set_hotkey", ...)`, while Rust registers `update_hotkey_map`, so custom hotkeys fail to save.
  2. `handle_serial_line` fires `enigo` keystrokes on every `PRESSED` line (including Test Mode `emulate_button_press`) across **all 11 modes** rather than gating to `OperatingMode.Simple` (`0`).
- **Arrow Key Token Mismatch & Ephemeral Storage ([TD-003](../../technical-debt.md)):** `KeybindingInput` records `"ARROWUP"`/`"ARROWDOWN"`/`"ARROWLEFT"`/`"ARROWRIGHT"`, whereas `parse_special_key` expects `"up"`/`"uparrow"` (etc.), and `AppState.hotkeys` is not persisted to `localStorage`.

## 8. Acceptance Checklist
- [ ] Launching on macOS without Accessibility permission displays `AccessibilityPermissionBanner` and skips `enigo` without crashing when buttons are pressed.
- [ ] Clicking `Grant Permission` opens macOS System Settings -> Accessibility, and toggling trust on hides the banner within `3 s`.
- [ ] Pressing a button box (`1`–`9`) on a trusted macOS host synthesizes its mapped keystroke from the background reader thread without `SIGTRAP`.
- [ ] Launching on iPadOS compiles cleanly without `enigo` and never displays `AccessibilityPermissionBanner`.
