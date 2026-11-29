mod ble;
mod macros;
mod quiz_media;
mod serial;

#[cfg(not(target_os = "ios"))]
use tauri::Manager;
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
};

use ble::{connect_ble_device, disconnect_ble_device, list_ble_devices, send_ble_cmd, BleState};
use quiz_media::{
    begin_quiz_media_upload, delete_quiz_media, duplicate_quiz_media_dir, export_quiz_bundle,
    finish_quiz_media_upload, import_quiz_bundle, pick_and_import_quiz_media, prune_quiz_media,
    reconcile_quiz_media_dirs, write_quiz_media_chunk, QuizMediaState,
};
use serial::{
    connect_serial_port, disconnect_serial_port, emulate_button_press, get_hotkey_map,
    has_accessibility_permission, list_serial_ports, open_accessibility_settings, send_serial_cmd,
    set_hotkey, set_macros_enabled, update_hotkey_map, AppState,
};

#[cfg(target_os = "ios")]
extern "C" {
    fn open_ios_projector_view(url: *const std::ffi::c_char);
    fn is_external_screen_connected() -> bool;
}

#[tauri::command]
fn is_ios() -> bool {
    cfg!(target_os = "ios")
}

#[tauri::command]
fn has_external_display() -> bool {
    #[cfg(target_os = "ios")]
    {
        unsafe { is_external_screen_connected() }
    }
    #[cfg(not(target_os = "ios"))]
    {
        true
    }
}

#[tauri::command]
async fn open_projector_window(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        let url = "index.html?view=projector";
        if let Ok(c_url) = std::ffi::CString::new(url) {
            unsafe {
                open_ios_projector_view(c_url.as_ptr());
            }
        }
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
    #[cfg(target_os = "ios")]
    {
        tauri::Builder::default()
            .plugin(tauri_plugin_opener::init())
            .manage(AppState::default())
            .manage(BleState::default())
            .manage(QuizMediaState::default())
            .register_asynchronous_uri_scheme_protocol(
                "qhmedia",
                quiz_media::protocol::handle_qhmedia_protocol,
            )
            .setup(|app| {
                quiz_media::init_quiz_media(app.handle()).map_err(std::io::Error::other)?;
                Ok(())
            })
            .invoke_handler(tauri::generate_handler![
                is_ios,
                has_external_display,
                list_serial_ports,
                connect_serial_port,
                disconnect_serial_port,
                send_serial_cmd,
                set_hotkey,
                update_hotkey_map,
                get_hotkey_map,
                set_macros_enabled,
                has_accessibility_permission,
                open_accessibility_settings,
                open_projector_window,
                emulate_button_press,
                save_json_file,
                list_ble_devices,
                connect_ble_device,
                disconnect_ble_device,
                send_ble_cmd,
                pick_and_import_quiz_media,
                begin_quiz_media_upload,
                write_quiz_media_chunk,
                finish_quiz_media_upload,
                delete_quiz_media,
                prune_quiz_media,
                reconcile_quiz_media_dirs,
                duplicate_quiz_media_dir,
                export_quiz_bundle,
                import_quiz_bundle
            ])
            .run(tauri::generate_context!())
            .expect("error while running tauri application");
    }

    #[cfg(not(target_os = "ios"))]
    {
        tauri::Builder::default()
            .plugin(tauri_plugin_opener::init())
            .manage(AppState::default())
            .manage(BleState::default())
            .manage(QuizMediaState::default())
            .register_asynchronous_uri_scheme_protocol(
                "qhmedia",
                quiz_media::protocol::handle_qhmedia_protocol,
            )
            .invoke_handler(tauri::generate_handler![
                is_ios,
                has_external_display,
                list_serial_ports,
                connect_serial_port,
                disconnect_serial_port,
                send_serial_cmd,
                set_hotkey,
                update_hotkey_map,
                get_hotkey_map,
                set_macros_enabled,
                has_accessibility_permission,
                open_accessibility_settings,
                open_projector_window,
                emulate_button_press,
                save_json_file,
                list_ble_devices,
                connect_ble_device,
                disconnect_ble_device,
                send_ble_cmd,
                pick_and_import_quiz_media,
                begin_quiz_media_upload,
                write_quiz_media_chunk,
                finish_quiz_media_upload,
                delete_quiz_media,
                prune_quiz_media,
                reconcile_quiz_media_dirs,
                duplicate_quiz_media_dir,
                export_quiz_bundle,
                import_quiz_bundle
            ])
            .setup(|app| {
                quiz_media::init_quiz_media(app.handle()).map_err(std::io::Error::other)?;

                #[cfg(target_os = "macos")]
                set_macos_dock_icon();

                // Create menu items for the system tray
                let quit_i =
                    MenuItem::with_id(app, "quit", "Quit Hello Party Quest", true, None::<&str>)?;
                let show_i = MenuItem::with_id(app, "show", "Show Dashboard", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

                // Build Tray Icon from the monochrome template image
                let icon =
                    tauri::image::Image::from_bytes(include_bytes!("../icons/tray-icon.png"))
                        .expect("failed to load tray icon");

                let _tray = TrayIconBuilder::new()
                    .icon(icon)
                    .icon_as_template(true)
                    .menu(&menu)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => {
                            app.exit(0);
                        }
                        "show" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app)?;

                Ok(())
            })
            // Intercept close button clicks on the main dashboard window to hide in tray;
            // allow secondary windows (such as "projector") to close and unmount cleanly.
            .on_window_event(|window, event| {
                if window.label() == "main" {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            })
            .run(tauri::generate_context!())
            .expect("error while running tauri application");
    }
}
