#![allow(dead_code)]

use enigo::{Enigo, Key, KeyboardControllable};

pub fn trigger_macro(macro_str: &str) {
    let mut enigo = Enigo::new();
    
    // Split the macro by '+' to check for combinations (e.g. Cmd+Space, Ctrl+Alt+Tab)
    let parts: Vec<&str> = macro_str.split('+').collect();
    
    if parts.len() == 1 {
        // Single key press
        let key_str = parts[0];
        if key_str.len() == 1 {
            let ch = key_str.chars().next().unwrap();
            enigo.key_click(Key::Layout(ch));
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
                        target_key = Some(Key::Layout(other.chars().next().unwrap()));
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
