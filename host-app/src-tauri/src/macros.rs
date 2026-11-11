#[cfg(target_os = "ios")]
pub fn trigger_macro(_app_handle: &tauri::AppHandle, _macro_str: &str) {
    // OS hotkey macro emulation is unavailable in the iOS/iPadOS sandbox.
}

#[cfg(not(target_os = "ios"))]
mod desktop {
    use enigo::{Direction, Enigo, Key, Keyboard, Settings};
    use std::cell::RefCell;
    use std::panic::{catch_unwind, AssertUnwindSafe};
    use tauri::{AppHandle, Emitter};

    use crate::serial::has_accessibility_permission;

    thread_local! {
        static MAIN_ENIGO: RefCell<Option<Enigo>> = const { RefCell::new(None) };
    }

    #[cfg(target_os = "macos")]
    fn macos_carbon_keycode(ch: char) -> Option<u32> {
        // Standard macOS Virtual Keycodes from Carbon HIToolbox Events.h (US ANSI physical layout).
        // Using Key::Other(keycode) avoids calling TISCopyCurrentKeyboardInputSource via Key::Unicode.
        match ch.to_ascii_lowercase() {
            'a' => Some(0x00),
            's' => Some(0x01),
            'd' => Some(0x02),
            'f' => Some(0x03),
            'h' => Some(0x04),
            'g' => Some(0x05),
            'z' => Some(0x06),
            'x' => Some(0x07),
            'c' => Some(0x08),
            'v' => Some(0x09),
            'b' => Some(0x0B),
            'q' => Some(0x0C),
            'w' => Some(0x0D),
            'e' => Some(0x0E),
            'r' => Some(0x0F),
            'y' => Some(0x10),
            't' => Some(0x11),
            '1' | '!' => Some(0x12),
            '2' | '@' => Some(0x13),
            '3' | '#' => Some(0x14),
            '4' | '$' => Some(0x15),
            '6' | '^' => Some(0x16),
            '5' | '%' => Some(0x17),
            '=' | '+' => Some(0x18),
            '9' | '(' => Some(0x19),
            '7' | '&' => Some(0x1A),
            '-' | '_' => Some(0x1B),
            '8' | '*' => Some(0x1C),
            '0' | ')' => Some(0x1D),
            ']' | '}' => Some(0x1E),
            'o' => Some(0x1F),
            'u' => Some(0x20),
            '[' | '{' => Some(0x21),
            'i' => Some(0x22),
            'p' => Some(0x23),
            'l' => Some(0x25),
            'j' => Some(0x26),
            '\'' | '"' => Some(0x27),
            'k' => Some(0x28),
            ';' | ':' => Some(0x29),
            '\\' | '|' => Some(0x2A),
            ',' | '<' => Some(0x2B),
            '/' | '?' => Some(0x2C),
            'n' => Some(0x2D),
            'm' => Some(0x2E),
            '.' | '>' => Some(0x2F),
            '`' | '~' => Some(0x32),
            _ => None,
        }
    }

    fn char_to_key(ch: char) -> Option<Key> {
        if ch == ' ' {
            return Some(Key::Space);
        }
        if ch.is_control() {
            return None;
        }
        #[cfg(target_os = "macos")]
        {
            if let Some(code) = macos_carbon_keycode(ch) {
                return Some(Key::Other(code));
            }
            if ch.is_ascii() {
                return None;
            }
        }
        Some(Key::Unicode(ch))
    }

    fn parse_modifier(token: &str) -> Option<Key> {
        match token.trim().to_ascii_uppercase().as_str() {
            "CMD" | "COMMAND" | "META" | "SUPER" | "WIN" | "WINDOWS" => Some(Key::Meta),
            "CTRL" | "CONTROL" => Some(Key::Control),
            "SHIFT" => Some(Key::Shift),
            "ALT" | "OPTION" | "OPT" => Some(Key::Alt),
            _ => None,
        }
    }

    fn parse_key_token(token: &str) -> Option<Key> {
        if token == " " {
            return Some(Key::Space);
        }

        let trimmed = token.trim();
        if trimmed.is_empty() {
            return None;
        }

        match trimmed.to_ascii_uppercase().as_str() {
            "ARROWUP" | "UP" | "UPARROW" => return Some(Key::UpArrow),
            "ARROWDOWN" | "DOWN" | "DOWNARROW" => return Some(Key::DownArrow),
            "ARROWLEFT" | "LEFT" | "LEFTARROW" => return Some(Key::LeftArrow),
            "ARROWRIGHT" | "RIGHT" | "RIGHTARROW" => return Some(Key::RightArrow),
            "SPACE" | "SPACEBAR" => return Some(Key::Space),
            "ENTER" | "RETURN" => return Some(Key::Return),
            "ESCAPE" | "ESC" => return Some(Key::Escape),
            "TAB" => return Some(Key::Tab),
            "BACKSPACE" => return Some(Key::Backspace),
            "DELETE" | "DEL" | "FORWARDDELETE" => return Some(Key::Delete),
            "HOME" => return Some(Key::Home),
            "END" => return Some(Key::End),
            "PAGEUP" | "PGUP" => return Some(Key::PageUp),
            "PAGEDOWN" | "PGDN" => return Some(Key::PageDown),
            "CAPSLOCK" => return Some(Key::CapsLock),
            "F1" => return Some(Key::F1),
            "F2" => return Some(Key::F2),
            "F3" => return Some(Key::F3),
            "F4" => return Some(Key::F4),
            "F5" => return Some(Key::F5),
            "F6" => return Some(Key::F6),
            "F7" => return Some(Key::F7),
            "F8" => return Some(Key::F8),
            "F9" => return Some(Key::F9),
            "F10" => return Some(Key::F10),
            "F11" => return Some(Key::F11),
            "F12" => return Some(Key::F12),
            "F13" => return Some(Key::F13),
            "F14" => return Some(Key::F14),
            "F15" => return Some(Key::F15),
            "F16" => return Some(Key::F16),
            "F17" => return Some(Key::F17),
            "F18" => return Some(Key::F18),
            "F19" => return Some(Key::F19),
            "F20" => return Some(Key::F20),
            "NUMPAD0" => return Some(Key::Numpad0),
            "NUMPAD1" => return Some(Key::Numpad1),
            "NUMPAD2" => return Some(Key::Numpad2),
            "NUMPAD3" => return Some(Key::Numpad3),
            "NUMPAD4" => return Some(Key::Numpad4),
            "NUMPAD5" => return Some(Key::Numpad5),
            "NUMPAD6" => return Some(Key::Numpad6),
            "NUMPAD7" => return Some(Key::Numpad7),
            "NUMPAD8" => return Some(Key::Numpad8),
            "NUMPAD9" => return Some(Key::Numpad9),
            "NUMPADADD" | "ADD" => return Some(Key::Add),
            "NUMPADSUBTRACT" | "SUBTRACT" => return Some(Key::Subtract),
            "NUMPADMULTIPLY" | "MULTIPLY" => return Some(Key::Multiply),
            "NUMPADDIVIDE" | "DIVIDE" => return Some(Key::Divide),
            "NUMPADDECIMAL" | "DECIMAL" => return Some(Key::Decimal),
            _ => {}
        }

        let mut chars = trimmed.chars();
        if let (Some(ch), None) = (chars.next(), chars.next()) {
            return char_to_key(ch);
        }

        None
    }

    fn parse_macro_combo(macro_str: &str) -> Option<(Vec<Key>, Key)> {
        if macro_str.is_empty() {
            return None;
        }
        if macro_str == " " {
            return Some((Vec::new(), Key::Space));
        }

        let mut modifiers: Vec<Key> = Vec::new();
        let mut rest = macro_str;

        while let Some((prefix, after)) = rest.split_once('+') {
            if after.is_empty() {
                break;
            }
            if let Some(modifier) = parse_modifier(prefix) {
                if !modifiers.contains(&modifier) {
                    modifiers.push(modifier);
                }
                rest = after;
            } else {
                break;
            }
        }

        let target_key = parse_key_token(rest)?;
        Some((modifiers, target_key))
    }

    fn execute_combo_on_main_thread(modifiers: &[Key], target_key: Key) -> Result<(), String> {
        if !has_accessibility_permission() {
            return Err(
                "Keystroke emulation skipped: Accessibility permission is not granted.".to_string(),
            );
        }

        MAIN_ENIGO.with(|slot| {
            let mut borrow = slot.borrow_mut();
            if borrow.is_none() {
                let settings = Settings {
                    open_prompt_to_get_permissions: false,
                    release_keys_when_dropped: true,
                    ..Settings::default()
                };
                let instance = Enigo::new(&settings)
                    .map_err(|e| format!("Failed to initialize Enigo keystroke engine: {e}"))?;
                *borrow = Some(instance);
            }

            let Some(enigo) = borrow.as_mut() else {
                return Err("Enigo instance unavailable".to_string());
            };

            let mut pressed_modifiers: Vec<Key> = Vec::with_capacity(modifiers.len());
            let mut action_error: Option<String> = None;

            for &modifier in modifiers {
                if let Err(e) = enigo.key(modifier, Direction::Press) {
                    action_error = Some(format!("Failed to press modifier {modifier:?}: {e}"));
                    break;
                }
                pressed_modifiers.push(modifier);
            }

            if action_error.is_none() {
                if let Err(e) = enigo.key(target_key, Direction::Click) {
                    action_error = Some(format!("Failed to trigger key {target_key:?}: {e}"));
                }
            }

            // Always release all pressed modifiers in reverse order, even if an error occurred.
            for &modifier in pressed_modifiers.iter().rev() {
                let _ = enigo.key(modifier, Direction::Release);
            }

            if let Some(err) = action_error {
                *borrow = None;
                return Err(err);
            }

            Ok(())
        })
    }

    pub fn trigger_macro(app_handle: &AppHandle, macro_str: &str) {
        if !has_accessibility_permission() {
            let _ = app_handle.emit(
                "serial-rx",
                "ERROR: Keystroke emulation skipped. Hello Party Quest lacks Accessibility permissions. Please grant them in System Settings.",
            );
            return;
        }

        let Some((modifiers, target_key)) = parse_macro_combo(macro_str) else {
            let _ = app_handle.emit(
                "serial-rx",
                format!("ERROR: Unsupported hotkey binding '{macro_str}'."),
            );
            return;
        };

        let app_for_task = app_handle.clone();
        let dispatch_result = app_handle.run_on_main_thread(move || {
            let outcome = catch_unwind(AssertUnwindSafe(|| {
                execute_combo_on_main_thread(&modifiers, target_key)
            }));

            match outcome {
                Ok(Ok(())) => {}
                Ok(Err(err_msg)) => {
                    let _ = app_for_task.emit("serial-rx", format!("ERROR: {err_msg}"));
                }
                Err(_) => {
                    MAIN_ENIGO.with(|slot| {
                        *slot.borrow_mut() = None;
                    });
                    let _ = app_for_task.emit(
                        "serial-rx",
                        "ERROR: Macro trigger panicked unexpectedly on main thread.",
                    );
                }
            }
        });

        if dispatch_result.is_err() {
            let _ = app_handle.emit(
                "serial-rx",
                "ERROR: Failed to dispatch macro onto macOS main thread.",
            );
        }
    }
}

#[cfg(not(target_os = "ios"))]
pub use desktop::trigger_macro;
