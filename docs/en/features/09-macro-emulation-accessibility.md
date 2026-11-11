# Macro Emulation & Accessibility

> **Status:** Implemented · **Code:** `host-app/src-tauri/src/macros.rs`, `host-app/src-tauri/src/serial.rs`, `host-app/src/hooks/useAccessibilityPermission.ts`, `host-app/src/components/AccessibilityPermissionBanner.tsx`, `host-app/src/components/App/OperatorApp.tsx` · **Related:** [01 Architecture](../01_architecture.md), [04 Setup & Build](../04_setup_and_build.md), [06 Troubleshooting](../06_troubleshooting.md)

## 1. Overview
Desktop OS keyboard shortcut synthesis (`enigo 0.6`) in the Tauri Rust backend that translates wireless Button Box `PRESSED` events into native keystrokes for external quiz, presentation, or broadcast apps (PowerPoint, Keynote, OBS, Kahoot), strictly gated to **Mode 0 — Direct Emulation** (`OperatingMode.Simple`) via `set_macros_enabled` and paired with macOS `AXIsProcessTrusted()` permission preflight polling.

## 2. User Experience
- **Operator Console (Mac vs iPad):**
  - **macOS Warning Banner (`AccessibilityPermissionBanner`):** When macOS Accessibility trust is missing, a prominent top warning banner explains that macro emulation is paused and provides a **Grant Permission** button opening `System Settings -> Privacy & Security -> Accessibility`. Once granted, polling (`3000 ms`) dismisses the banner automatically without restarting the app.
  - **Per-Card Hotkey Input (`DeviceCardConfig`):** Each `DeviceCard` includes a `KeybindingInput` recorder displaying and saving (`set_hotkey` / `update_hotkey_map`) the bound shortcut.
  - **iPadOS Behavior:** Sandboxed iOS apps cannot inject system-wide keystrokes; `trigger_macro` compiles to a no-op stub and `has_accessibility_permission` returns `true` so the warning banner never appears on iPad.
- **Spectator Projector:** Unaffected; keystrokes target the focused desktop application on the host Mac.
- **Hardware Feedback:** Standard `PRESSED` → hub ACK flash on the Button Box; if macOS Accessibility trust is missing while `macros_enabled` is active, Rust logs an `ERROR:` notice to the `Live Serial Console`.

## 3. Rules & Behaviour
- **Strict Mode 0 Gating (`set_macros_enabled`):** `AppState.macros_enabled: Arc<AtomicBool>` defaults to `false`. `OperatorApp.tsx` syncs `set_macros_enabled(mode === OperatingMode.Simple && !isMasterPaused && !buzzToAssignTeamId)` so button presses in competitive game modes (`1`–`10`), during Master Pause, or during Buzz-to-Assign never emit OS keystrokes.
- **Default Digit Mapping (`AppState::default`):** Initializes `AppState.hotkeys` with `"1"`–`"9"` for Boxes `1`–`9` and `"0"` for Box `10` (with digit fallback for unmapped IDs `<= 9`). Custom bindings update live via `set_hotkey(boxId, hotkey)` (or alias `update_hotkey_map`).
- **Modifier Chord & Special Key Parsing (`macros::trigger_macro`):**
  - Splits `macro_str` on `'+'`, presses modifiers down (`cmd`/`command`/`meta`/`super`/`win`, `ctrl`/`control`, `shift`, `alt`/`option`/`opt`), taps target keys (`space`, `enter`/`return`, `tab`, `backspace`, `delete`, `escape`/`esc`, `arrowup`/`up`, `arrowdown`/`down`, `arrowleft`/`left`, `arrowright`/`right`, `home`, `end`, `pageup`, `pagedown`, `f1`–`f20`, `numpad0`–`numpad9`, or single ASCII/Unicode characters), and releases modifiers in reverse order.
- **macOS Thread & Crash Safety:**
  - `handle_serial_line` checks `macros_enabled` and `has_accessibility_permission()` (`AXIsProcessTrusted()`) before calling `trigger_macro` and wraps execution in `std::panic::catch_unwind`.
  - `char_to_key` maps ASCII characters directly to macOS Carbon virtual keycodes (`Key::Other(code)`) rather than `Key::Unicode` layout queries, avoiding background-thread `TISCopyCurrentKeyboardInputSource` `SIGTRAP` crashes.

## 4. Configuration & Persistence
| State / Timer | Location | Value / Default | Persistence |
| :--- | :--- | :--- | :--- |
| `AppState.macros_enabled` | `src-tauri/src/serial.rs` | `AtomicBool` (`false` default; `true` only in unpaused `OperatingMode.Simple`) | Synced via `set_macros_enabled` IPC. |
| `AppState.hotkeys` | `src-tauri/src/serial.rs` | `HashMap<u8, String>` (`1..9 -> "1".."9"`, `10 -> "0"`) | Session Rust + React state (`get_hotkey_map` / `set_hotkey`). |
| Permission Poll Interval | `useAccessibilityPermission.ts` | `3000 ms` `setInterval` | Queries `invoke("has_accessibility_permission")`. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Press["BOX_ID:<id>:STATUS:PRESSED"] --> Handler["serial::handle_serial_line"]
  Handler -->|"emit('button-event')"| UI["React UI & Game Modes"]
  Handler -->|"macros_enabled == true"| Guard{"AXIsProcessTrusted?"}
  Guard -->|"true (macOS/Win/Linux)"| Enigo["catch_unwind -> macros::trigger_macro (Carbon Key::Other)"]
  Guard -->|"false (macOS)"| Log["emit('serial-rx', 'ERROR: Accessibility...')"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `accessibilityTitle`, `accessibilityDesc`, `grantPermission`, `macroAction`, `pressHotkey`, `recordKey`, `save`.

## 7. Limitations & Edge Cases
- **Session-Scoped Custom Hotkeys:** Custom per-box hotkey edits (`set_hotkey`) live in Rust `AppState.hotkeys` and React state for the active app session and reset to default `"1"`–`"9"` / `"0"` bindings when quitting the app.
- **iPadOS Sandbox Restriction:** System-wide keystroke injection is prohibited on iPadOS; macro chords execute on desktop targets only.

## 8. Acceptance Checklist
- [ ] Launching on macOS without Accessibility permission displays `AccessibilityPermissionBanner` and skips `enigo` without crashing when buttons are pressed.
- [ ] Clicking `Grant Permission` opens macOS System Settings -> Accessibility, and toggling trust on hides the banner within `3 s`.
- [ ] Pressing a button box (`1`–`10`) on a trusted macOS host in **Direct Emulation** synthesizes its mapped keystroke (`"1"`–`"9"` / `"0"` or custom chord) without `SIGTRAP`, and emits **zero** keystrokes in Modes `1`–`10` or during Master Pause.
- [ ] Launching on iPadOS compiles cleanly without `enigo` and never displays `AccessibilityPermissionBanner`.
