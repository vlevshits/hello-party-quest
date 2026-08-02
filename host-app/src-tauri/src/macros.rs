#![allow(dead_code)]

#[cfg(target_os = "ios")]
pub fn trigger_macro(_macro_str: &str) {
    // OS hotkey macro emulation is unavailable in iOS sandbox
}

#[cfg(not(target_os = "ios"))]
use enigo::{Enigo, Key, KeyboardControllable};

#[cfg(not(target_os = "ios"))]
fn char_to_key(ch: char) -> Key {
    #[cfg(target_os = "macos")]
    {
        // Bypassing Key::Layout(char) layout queries on macOS because they cause SIGTRAP/EXC_BREAKPOINT crashes.
        // Map alphanumeric characters to standard macOS Virtual Keycodes (from Carbon's Events.h).
        let raw_code = match ch.to_ascii_lowercase() {
            'a' => Some(0),
            's' => Some(1),
            'd' => Some(2),
            'f' => Some(3),
            'h' => Some(4),
            'g' => Some(5),
            'z' => Some(6),
            'x' => Some(7),
            'c' => Some(8),
            'v' => Some(9),
            'b' => Some(11),
            'q' => Some(12),
            'w' => Some(13),
            'e' => Some(14),
            'r' => Some(15),
            'y' => Some(16),
            't' => Some(17),
            '1' => Some(18),
            '2' => Some(19),
            '3' => Some(20),
            '4' => Some(21),
            '6' => Some(22),
            '5' => Some(23),
            '9' => Some(25),
            '7' => Some(26),
            '8' => Some(28),
            '0' => Some(29),
            'o' => Some(31),
            'u' => Some(32),
            'i' => Some(34),
            'p' => Some(35),
            'l' => Some(37),
            'j' => Some(38),
            'k' => Some(40),
            'n' => Some(45),
            'm' => Some(46),
            _ => None,
        };
        if let Some(code) = raw_code {
            return Key::Raw(code);
        }
    }
    Key::Layout(ch)
}

#[cfg(not(target_os = "ios"))]
pub fn trigger_macro(macro_str: &str) {
    let mut enigo = Enigo::new();
    
    // Split the macro by '+' to check for combinations (e.g. Cmd+Space, Ctrl+Alt+Tab)
    let parts: Vec<&str> = macro_str.split('+').collect();
    
    if parts.len() == 1 {
        // Single key press
        let key_str = parts[0];
        if key_str.len() == 1 {
            let ch = key_str.chars().next().unwrap();
            enigo.key_click(char_to_key(ch));
        } else {
            if let Some(key) = parse_special_key(key_str) {
                enigo.key_click(key);
            }
        }
    } else {
        // Modifier combination
        let mut modifiers = Vec::new();
        let mut target_key = None;
        
        for part in parts {
            match part.to_lowercase().as_str() {
                "cmd" | "command" | "meta" => modifiers.push(Key::Meta),
                "ctrl" | "control" => modifiers.push(Key::Control),
                "shift" => modifiers.push(Key::Shift),
                "alt" | "option" => modifiers.push(Key::Alt),
                other => {
                    if other.len() == 1 {
                        target_key = Some(char_to_key(other.chars().next().unwrap()));
                    } else {
                        target_key = parse_special_key(other);
                    }
                }
            }
        }
        
        // Press all modifiers
        for &modifier in &modifiers {
            enigo.key_down(modifier);
        }
        
        // Click the target key
        if let Some(key) = target_key {
            enigo.key_click(key);
        }
        
        // Release all modifiers in reverse order
        for &modifier in modifiers.iter().rev() {
            enigo.key_up(modifier);
        }
    }
}

#[cfg(not(target_os = "ios"))]
fn parse_special_key(s: &str) -> Option<Key> {
    match s.to_lowercase().as_str() {
        "return" | "enter" => Some(Key::Return),
        "space" => Some(Key::Space),
        "backspace" => Some(Key::Backspace),
        "escape" | "esc" => Some(Key::Escape),
        "tab" => Some(Key::Tab),
        "up" | "uparrow" => Some(Key::UpArrow),
        "down" | "downarrow" => Some(Key::DownArrow),
        "left" | "leftarrow" => Some(Key::LeftArrow),
        "right" | "rightarrow" => Some(Key::RightArrow),
        _ => None,
    }
}
