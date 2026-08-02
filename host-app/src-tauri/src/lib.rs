mod macros;
mod serial;
mod ble;

use tauri::Manager;

#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem}, 
    tray::{TrayIconBuilder, TrayIconEvent, MouseButton}
};

use serial::{
    AppState, list_serial_ports, connect_serial_port, 
    disconnect_serial_port, send_serial_cmd, update_hotkey_map, get_hotkey_map,
    has_accessibility_permission, open_accessibility_settings, emulate_button_press
};

use ble::{
    BleState, list_ble_devices, connect_ble_device, disconnect_ble_device, send_ble_cmd
};


#[cfg(target_os = "ios")]
fn call_ios_open_projector_view(url_str: &str) {
    use objc2::runtime::AnyClass;
    use objc2::msg_send;
    use objc2_foundation::NSString;
    use std::ffi::CStr;

    let ns_url = NSString::from_str(url_str);
    let name1 = CStr::from_bytes_with_nul(b"ExternalDisplayManager\0").unwrap();
    let name2 = CStr::from_bytes_with_nul(b"Hello_Party_Quest.ExternalDisplayManager\0").unwrap();

    let cls = AnyClass::get(name1).or_else(|| AnyClass::get(name2));

    if let Some(cls) = cls {
        unsafe {
            let shared: *mut objc2::runtime::AnyObject = msg_send![cls, shared];
            if !shared.is_null() {
                let _: () = msg_send![shared, openProjectorView: &*ns_url];
            } else {
                eprintln!("[Rust] ExternalDisplayManager.shared is null");
            }
        }
    } else {
        eprintln!("[Rust] ExternalDisplayManager class not found in ObjC runtime");
    }
}

#[tauri::command]
async fn open_projector_window(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        call_ios_open_projector_view("index.html?view=projector");
        let _ = app;
        Ok(())
    }
    #[cfg(not(target_os = "ios"))]
    {
        if let Some(window) = app.get_webview_window("projector") {
            let _ = window.show();
            let _ = window.set_focus();
        } else {
            let _window = tauri::WebviewWindowBuilder::new(
                &app,
                "projector",
                tauri::WebviewUrl::App("index.html?view=projector".into()),
            )
            .title("Hello Party Quest - Projector Screen")
            .inner_size(1024.0, 768.0)
            .build()
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[tauri::command]
async fn save_json_file(default_name: String, content: String) -> Result<bool, String> {
    #[cfg(target_os = "ios")]
    {
        let _ = (default_name, content);
        Ok(false)
    }
    #[cfg(not(target_os = "ios"))]
    {
        let file_path = rfd::AsyncFileDialog::new()
            .set_file_name(&default_name)
            .add_filter("JSON", &["json"])
            .save_file()
            .await;

        if let Some(file) = file_path {
            std::fs::write(file.path(), content).map_err(|e| e.to_string())?;
            Ok(true)
        } else {
            Ok(false)
        }
    }
}

#[cfg(target_os = "macos")]
fn set_macos_dock_icon() {
    use objc2::AnyThread;
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::{MainThreadMarker, NSData};

    let icon_bytes = include_bytes!("../icons/icon.png");
    let data = NSData::with_bytes(icon_bytes);
    if let Some(ns_image) = NSImage::initWithData(NSImage::alloc(), &data) {

        if let Some(mtm) = MainThreadMarker::new() {
            let app = NSApplication::sharedApplication(mtm);
            unsafe {
                app.setApplicationIconImage(Some(&ns_image));
            }
        }
    }
}


#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .manage(BleState::default())
        .invoke_handler(tauri::generate_handler![
            list_serial_ports,
            connect_serial_port,
            disconnect_serial_port,
            send_serial_cmd,
            update_hotkey_map,
            get_hotkey_map,
            has_accessibility_permission,
            open_accessibility_settings,
            open_projector_window,
            emulate_button_press,
            save_json_file,
            list_ble_devices,
            connect_ble_device,
            disconnect_ble_device,
            send_ble_cmd
        ])
        .setup(|app| {
            let _ = app;
            #[cfg(target_os = "macos")]
            set_macos_dock_icon();

            #[cfg(desktop)]
            {
                // Create menu items for the system tray
                let quit_i = MenuItem::with_id(app, "quit", "Quit Hello Party Quest", true, None::<&str>)?;
                let show_i = MenuItem::with_id(app, "show", "Show Dashboard", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

                // Build Tray Icon from the monochrome template image
                let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/tray-icon.png"))
                    .expect("failed to load tray icon");

                let _tray = TrayIconBuilder::new()
                    .icon(icon)
                    .icon_as_template(true)
                    .menu(&menu)
                    .on_menu_event(|app, event| {
                        match event.id.as_ref() {
                            "quit" => {
                                std::process::exit(0);
                            }
                            "show" => {
                                if let Some(window) = app.get_webview_window("main") {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                            _ => {}
                        }
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }

            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = window.hide();
        }
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
