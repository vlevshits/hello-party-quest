mod macros;
mod serial;

use serial::{
    AppState, list_serial_ports, connect_serial_port, 
    disconnect_serial_port, send_serial_cmd, update_hotkey_map, get_hotkey_map
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            list_serial_ports,
            connect_serial_port,
            disconnect_serial_port,
            send_serial_cmd,
            update_hotkey_map,
            get_hotkey_map
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
