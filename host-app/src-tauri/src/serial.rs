use tauri::{AppHandle, State, Emitter, Manager};
#[cfg(not(target_os = "ios"))]
use serialport::{SerialPort, available_ports};
use std::sync::{Arc, Mutex};
#[cfg(not(target_os = "ios"))]
use std::io::{BufRead, BufReader, Write};
use std::collections::HashMap;
use std::panic::AssertUnwindSafe;
use crate::macros::trigger_macro;

// Application global state
#[derive(Default)]
pub struct AppState {
    #[cfg(not(target_os = "ios"))]
    pub port: Arc<Mutex<Option<Box<dyn SerialPort>>>>,
    #[cfg(target_os = "ios")]
    pub port: Arc<Mutex<Option<()>>>,
    pub hotkeys: Arc<Mutex<HashMap<u8, String>>>,
}

#[derive(Clone, serde::Serialize)]
struct ButtonEventPayload {
    box_id: u8,
    status: String,
}

// Commands exposed to React frontend

#[tauri::command]
pub fn list_serial_ports() -> Vec<String> {
    #[cfg(target_os = "ios")]
    {
        vec![]
    }
    #[cfg(not(target_os = "ios"))]
    {
        match available_ports() {
            Ok(ports) => ports
                .into_iter()
                .map(|p| p.port_name)
                .filter(|name| name.contains("usbserial") || name.contains("usbmodem") || name.contains("tty.usb"))
                .collect(),
            Err(_) => vec![],
        }
    }
}

#[tauri::command]
pub fn connect_serial_port(
    app_handle: AppHandle,
    state: State<'_, AppState>,
    port_name: String,
) -> Result<String, String> {
    #[cfg(target_os = "ios")]
    {
        let _ = (app_handle, state, port_name);
        Err("USB Serial port is not supported on iOS/iPadOS. Please use Bluetooth LE connection.".to_string())
    }
    #[cfg(not(target_os = "ios"))]
    {
        // Close existing connection if open
        {
            let mut port_guard = state.port.lock().unwrap();
            if port_guard.is_some() {
                *port_guard = None; // Drop will close the port
                std::thread::sleep(std::time::Duration::from_millis(150));
            }
        }

        // Open connection at 115200 baud
        let port = serialport::new(&port_name, 115_200)
            .timeout(std::time::Duration::from_millis(100))
            .open()
            .map_err(|e| format!("Failed to open port: {}", e))?;

        // Clone port reference for reading thread
        let port_read = port.try_clone().map_err(|e| format!("Failed to clone port: {}", e))?;

        // Store primary port in app state (for writes)
        {
            let mut port_guard = state.port.lock().unwrap();
            *port_guard = Some(port);
        }

        // Spawn reading thread
        let state_port_clone = state.port.clone();
        let app_handle_clone = app_handle.clone();
        
        std::thread::spawn(move || {
            let mut reader = BufReader::new(port_read);
            let mut line = String::new();
            
            loop {
                // Check if connection was closed in state
                {
                    let guard = state_port_clone.lock().unwrap();
                    if guard.is_none() {
                        break;
                    }
                }

                match reader.read_line(&mut line) {
                    Ok(bytes_read) => {
                        if bytes_read > 0 {
                            let trimmed = line.trim();
                            if !trimmed.is_empty() {
                                let _ = app_handle_clone.emit("serial-rx", trimmed.to_string());
                                handle_serial_line(trimmed, &app_handle_clone);
                            }
                            line.clear();
                        }
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {
                        // Normal timeout, continue loop
                    }
                    Err(_) => {
                        // Port error (e.g. device disconnected)
                        let _ = app_handle_clone.emit("serial-disconnected", ());
                        let mut guard = state_port_clone.lock().unwrap();
                        *guard = None;
                        break;
                    }
                }
            }
        });

        // Send LIST_DEVICES to populate the host UI with already-paired button boxes.
        {
            let mut port_guard = state.port.lock().unwrap();
            if let Some(ref mut port) = *port_guard {
                let _ = port.write_all(b"LIST_DEVICES\n");
                let _ = port.flush();
            }
        }

        Ok(format!("Successfully connected to {}", port_name))
    }
}

#[tauri::command]
pub fn disconnect_serial_port(state: State<'_, AppState>) -> Result<String, String> {
    let mut port_guard = state.port.lock().unwrap();
    if port_guard.is_some() {
        *port_guard = None;
        Ok("Disconnected".to_string())
    } else {
        Err("Not connected".to_string())
    }
}

#[tauri::command]
pub fn send_serial_cmd(state: State<'_, AppState>, cmd: String) -> Result<String, String> {
    #[cfg(target_os = "ios")]
    {
        let _ = (state, cmd);
        Err("Serial port is not supported on iOS/iPadOS".to_string())
    }
    #[cfg(not(target_os = "ios"))]
    {
        let mut port_guard = state.port.lock().unwrap();
        if let Some(ref mut port) = *port_guard {
            let formatted = if cmd.ends_with('\n') { cmd } else { format!("{}\n", cmd) };
            port.write_all(formatted.as_bytes())
                .map_err(|e| format!("Write error: {}", e))?;
            port.flush().map_err(|e| format!("Flush error: {}", e))?;
            Ok("Command sent".to_string())
        } else {
            Err("Serial port is not connected".to_string())
        }
    }
}

#[tauri::command]
pub fn update_hotkey_map(state: State<'_, AppState>, box_id: u8, hotkey: String) {
    let mut hotkeys_guard = state.hotkeys.lock().unwrap();
    hotkeys_guard.insert(box_id, hotkey);
}

#[tauri::command]
pub fn get_hotkey_map(state: State<'_, AppState>) -> HashMap<u8, String> {
    let hotkeys_guard = state.hotkeys.lock().unwrap();
    hotkeys_guard.clone()
}

// Helper to process events from the ESP32 Receiver (shared between Serial and BLE)
pub fn handle_serial_line(line: &str, app_handle: &AppHandle) {
    // Device discovery is handled via the LIST_DEVICES command sent on connect.
    // The receiver responds with BOX_ID:X:STATUS:Y lines which are parsed below.
    let parts: Vec<&str> = line.split(':').collect();
    if parts.len() == 4 && parts[0] == "BOX_ID" && parts[2] == "STATUS" {
        if let Ok(box_id) = parts[1].parse::<u8>() {
            let status = parts[3].to_string();
            
            // Dispatch reactive event to React UI
            let _ = app_handle.emit("button-event", ButtonEventPayload { box_id, status: status.clone() });
            
            // Execute OS keystrokes on click if macro is configured
            if status == "PRESSED" {
                let macro_str = {
                    let app_state = app_handle.state::<AppState>();
                    let hotkeys = app_state.hotkeys.lock().unwrap();
                    hotkeys.get(&box_id).cloned()
                };
                
                // Default to box ID string if within 0-9 range and not explicitly configured
                let final_macro = match macro_str {
                    Some(m) => Some(m),
                    None => {
                        if box_id <= 9 {
                            Some(box_id.to_string())
                        } else {
                            None
                        }
                    }
                };
                
                if let Some(m) = final_macro {
                    if !m.is_empty() {
                        // Check accessibility permissions first to avoid SIGABRT/crashes on macOS
                        if !has_accessibility_permission() {
                            let _ = app_handle.emit("serial-rx",
                                "ERROR: Keystroke emulation skipped. Hello Party Quest lacks Accessibility permissions. Please grant them in System Settings."
                            );
                            return;
                        }

                        let _ = app_handle.emit("serial-rx", format!("SYSTEM_MSG: Triggering macro '{}' for Box {}...", m, box_id));
                        
                        let result = std::panic::catch_unwind(AssertUnwindSafe(|| {
                            trigger_macro(&m);
                        }));
                        
                        if let Err(_) = result {
                            let _ = app_handle.emit("serial-rx",
                                "ERROR: Macro trigger failed unexpectedly."
                            );
                        }
                    }
                }
            }
        }
    } else if line.contains("Box ID:") {
        // Fallback discovery for SYSTEM_MSG lines like [NEW DEVICE] Box ID:1 | MAC:...
        if let Some(pos) = line.find("Box ID:") {
            let after = &line[pos + 7..];
            let id_str = after.split_whitespace().next().unwrap_or("").trim_matches('|');
            if let Ok(box_id) = id_str.parse::<u8>() {
                let _ = app_handle.emit("button-event", ButtonEventPayload { box_id, status: "IDLE".to_string() });
            }
        }
    }
}

#[tauri::command]
pub fn has_accessibility_permission() -> bool {
    #[cfg(target_os = "macos")]
    {
        #[link(name = "ApplicationServices", kind = "framework")]
        extern "C" {
            fn AXIsProcessTrusted() -> bool;
        }
        unsafe { AXIsProcessTrusted() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

#[tauri::command]
pub fn open_accessibility_settings() {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn();
    }
}

#[tauri::command]
pub fn emulate_button_press(app_handle: AppHandle, box_id: u8) {
    handle_serial_line(&format!("BOX_ID:{}:STATUS:PRESSED", box_id), &app_handle);
}

