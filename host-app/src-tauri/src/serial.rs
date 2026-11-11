#[cfg(not(target_os = "ios"))]
use serialport::{available_ports, SerialPort};
use std::collections::HashMap;
#[cfg(not(target_os = "ios"))]
use std::io::{BufRead, BufReader, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::macros::trigger_macro;

#[cfg(not(target_os = "ios"))]
pub struct SerialSession {
    pub port: Box<dyn SerialPort>,
    pub stop_flag: Arc<AtomicBool>,
}

#[cfg(not(target_os = "ios"))]
impl Drop for SerialSession {
    fn drop(&mut self) {
        self.stop_flag.store(true, Ordering::SeqCst);
    }
}

// Application global state
pub struct AppState {
    #[cfg(not(target_os = "ios"))]
    pub port: Arc<Mutex<Option<SerialSession>>>,
    #[cfg(target_os = "ios")]
    pub port: Arc<Mutex<Option<()>>>,
    pub hotkeys: Arc<Mutex<HashMap<u8, String>>>,
    pub macros_enabled: Arc<AtomicBool>,
}

impl Default for AppState {
    fn default() -> Self {
        let mut default_hotkeys = HashMap::with_capacity(10);
        for id in 1..=9u8 {
            default_hotkeys.insert(id, id.to_string());
        }
        default_hotkeys.insert(10, "0".to_string());

        Self {
            port: Arc::new(Mutex::new(None)),
            hotkeys: Arc::new(Mutex::new(default_hotkeys)),
            macros_enabled: Arc::new(AtomicBool::new(false)),
        }
    }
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
                .filter(|name| {
                    name.contains("usbserial")
                        || name.contains("usbmodem")
                        || name.contains("tty.usb")
                })
                .collect(),
            Err(_) => vec![],
        }
    }
}

#[tauri::command]
pub async fn connect_serial_port(
    app_handle: AppHandle,
    state: State<'_, AppState>,
    port_name: String,
) -> Result<String, String> {
    #[cfg(target_os = "ios")]
    {
        let _ = (app_handle, state, port_name);
        Err(
            "USB Serial port is not supported on iOS/iPadOS. Please use Bluetooth LE connection."
                .to_string(),
        )
    }
    #[cfg(not(target_os = "ios"))]
    {
        // Close existing connection if open without holding MutexGuard across .await
        let had_existing = {
            let mut port_guard = state.port.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(prev) = port_guard.take() {
                prev.stop_flag.store(true, Ordering::SeqCst);
                true
            } else {
                false
            }
        };

        if had_existing {
            tokio::time::sleep(std::time::Duration::from_millis(150)).await;
        }

        // Open connection at 115200 baud
        let mut port = serialport::new(&port_name, 115_200)
            .timeout(std::time::Duration::from_millis(100))
            .open()
            .map_err(|e| format!("Failed to open port: {e}"))?;

        // Clone port reference for dedicated OS reading thread
        let port_read = port
            .try_clone()
            .map_err(|e| format!("Failed to clone port: {e}"))?;

        // Send LIST_DEVICES immediately on connect to populate paired button boxes
        let _ = port.write_all(b"LIST_DEVICES\n");
        let _ = port.flush();

        let session_stop_flag = Arc::new(AtomicBool::new(false));

        // Store primary session in app state
        {
            let mut port_guard = state.port.lock().unwrap_or_else(|e| e.into_inner());
            *port_guard = Some(SerialSession {
                port,
                stop_flag: session_stop_flag.clone(),
            });
        }

        // Spawn dedicated OS reading thread isolated by per-session stop_flag
        let state_port_clone = state.port.clone();
        let app_handle_clone = app_handle.clone();
        let reader_stop_flag = session_stop_flag.clone();

        std::thread::spawn(move || {
            let mut reader = BufReader::new(port_read);
            let mut line = String::new();

            loop {
                if reader_stop_flag.load(Ordering::SeqCst) {
                    break;
                }

                match reader.read_line(&mut line) {
                    Ok(bytes_read) => {
                        if bytes_read > 0 {
                            if !reader_stop_flag.load(Ordering::SeqCst) {
                                let trimmed = line.trim();
                                if !trimmed.is_empty() {
                                    let _ = app_handle_clone.emit("serial-rx", trimmed.to_string());
                                    handle_serial_line(trimmed, &app_handle_clone);
                                }
                            }
                            line.clear();
                        }
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {
                        // Normal read timeout; loop and re-check stop_flag
                    }
                    Err(_) => {
                        let was_stopped = reader_stop_flag.swap(true, Ordering::SeqCst);
                        if !was_stopped {
                            let is_current_session = {
                                let mut guard =
                                    state_port_clone.lock().unwrap_or_else(|e| e.into_inner());
                                if guard
                                    .as_ref()
                                    .is_some_and(|s| Arc::ptr_eq(&s.stop_flag, &reader_stop_flag))
                                {
                                    *guard = None;
                                    true
                                } else {
                                    false
                                }
                            };
                            if is_current_session {
                                let _ = app_handle_clone.emit("serial-disconnected", ());
                            }
                        }
                        break;
                    }
                }
            }
        });

        Ok(format!("Successfully connected to {port_name}"))
    }
}

#[tauri::command]
pub fn disconnect_serial_port(state: State<'_, AppState>) -> Result<String, String> {
    #[cfg(target_os = "ios")]
    {
        let _ = state;
        Err("Not connected".to_string())
    }
    #[cfg(not(target_os = "ios"))]
    {
        let mut port_guard = state.port.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(prev) = port_guard.take() {
            prev.stop_flag.store(true, Ordering::SeqCst);
            Ok("Disconnected".to_string())
        } else {
            Err("Not connected".to_string())
        }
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
        let mut port_guard = state.port.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref mut session) = *port_guard {
            let formatted = if cmd.ends_with('\n') {
                cmd
            } else {
                format!("{cmd}\n")
            };
            session
                .port
                .write_all(formatted.as_bytes())
                .map_err(|e| format!("Write error: {e}"))?;
            session
                .port
                .flush()
                .map_err(|e| format!("Flush error: {e}"))?;
            Ok("Command sent".to_string())
        } else {
            Err("Serial port is not connected".to_string())
        }
    }
}

#[tauri::command]
pub fn set_hotkey(state: State<'_, AppState>, box_id: u8, hotkey: String) -> Result<(), String> {
    let mut hotkeys_guard = state.hotkeys.lock().unwrap_or_else(|e| e.into_inner());
    hotkeys_guard.insert(box_id, hotkey);
    Ok(())
}

#[tauri::command]
pub fn update_hotkey_map(state: State<'_, AppState>, box_id: u8, hotkey: String) {
    let mut hotkeys_guard = state.hotkeys.lock().unwrap_or_else(|e| e.into_inner());
    hotkeys_guard.insert(box_id, hotkey);
}

#[tauri::command]
pub fn get_hotkey_map(state: State<'_, AppState>) -> HashMap<u8, String> {
    let hotkeys_guard = state.hotkeys.lock().unwrap_or_else(|e| e.into_inner());
    hotkeys_guard.clone()
}

#[tauri::command]
pub fn set_macros_enabled(state: State<'_, AppState>, enabled: bool) -> Result<(), String> {
    state.macros_enabled.store(enabled, Ordering::SeqCst);
    Ok(())
}

// Helper to process events from the ESP32 Receiver (shared between Serial and BLE)
pub fn handle_serial_line(line: &str, app_handle: &AppHandle) {
    let parts: Vec<&str> = line.split(':').collect();
    if parts.len() == 4 && parts[0] == "BOX_ID" && parts[2] == "STATUS" {
        if let Ok(box_id) = parts[1].parse::<u8>() {
            let status = parts[3].to_string();

            // Dispatch reactive event to React UI
            let _ = app_handle.emit(
                "button-event",
                ButtonEventPayload {
                    box_id,
                    status: status.clone(),
                },
            );

            // Synthesize OS keystrokes ONLY when Direct Emulation (Simple Mode) has explicitly enabled macros
            if status == "PRESSED" {
                let app_state = app_handle.state::<AppState>();
                if !app_state.macros_enabled.load(Ordering::Relaxed) {
                    return;
                }

                let macro_opt = {
                    let hotkeys = app_state.hotkeys.lock().unwrap_or_else(|e| e.into_inner());
                    hotkeys.get(&box_id).cloned()
                };

                if let Some(m) = macro_opt {
                    if !m.is_empty() {
                        if !has_accessibility_permission() {
                            let _ = app_handle.emit(
                                "serial-rx",
                                "ERROR: Keystroke emulation skipped. Hello Party Quest lacks Accessibility permissions. Please grant them in System Settings.",
                            );
                            return;
                        }

                        let _ = app_handle.emit(
                            "serial-rx",
                            format!("SYSTEM_MSG: Triggering macro '{m}' for Box {box_id}..."),
                        );

                        trigger_macro(app_handle, &m);
                    }
                }
            }
        }
    } else if line.contains("Box ID:") {
        // Fallback discovery for SYSTEM_MSG lines like [NEW DEVICE] Box ID:1 | MAC:...
        if let Some(pos) = line.find("Box ID:") {
            let after = &line[pos + 7..];
            let id_str = after
                .split_whitespace()
                .next()
                .unwrap_or("")
                .trim_matches('|');
            if let Ok(box_id) = id_str.parse::<u8>() {
                let _ = app_handle.emit(
                    "button-event",
                    ButtonEventPayload {
                        box_id,
                        status: "IDLE".to_string(),
                    },
                );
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
    handle_serial_line(&format!("BOX_ID:{box_id}:STATUS:PRESSED"), &app_handle);
}
