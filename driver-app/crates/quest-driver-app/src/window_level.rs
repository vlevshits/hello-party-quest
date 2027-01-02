use gpui::Window;

/// Configures the given window to stay always on top of regular application windows.
///
/// - **macOS:** Sets `hidesOnDeactivate = NO`, `level = NSFloatingWindowLevel (3)`, and
///   `collectionBehavior = CanJoinAllSpaces | FullScreenAuxiliary` on the underlying `NSPanel`.
/// - **Windows:** Calls `SetWindowPos` with `HWND_TOPMOST` without moving, resizing, or activating.
/// - **Other platforms:** No-op fallback.
#[cfg(target_os = "macos")]
pub fn configure_always_on_top(window: &Window) {
    use objc2::msg_send;
    use objc2::runtime::{AnyObject, Bool};
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};

    const NS_FLOATING_WINDOW_LEVEL: isize = 3;
    const NS_WINDOW_COLLECTION_BEHAVIOR_CAN_JOIN_ALL_SPACES: usize = 1 << 0;
    const NS_WINDOW_COLLECTION_BEHAVIOR_FULL_SCREEN_AUXILIARY: usize = 1 << 8;

    let Ok(handle) = HasWindowHandle::window_handle(window) else {
        return;
    };
    let RawWindowHandle::AppKit(appkit) = handle.as_raw() else {
        return;
    };

    unsafe {
        let ns_view = appkit.ns_view.as_ptr().cast::<AnyObject>();
        if ns_view.is_null() {
            return;
        }
        let ns_window: *mut AnyObject = msg_send![ns_view, window];
        if ns_window.is_null() {
            return;
        }
        let _: () = msg_send![ns_window, setHidesOnDeactivate: Bool::NO];
        let _: () = msg_send![ns_window, setLevel: NS_FLOATING_WINDOW_LEVEL];
        let _: () = msg_send![
            ns_window,
            setCollectionBehavior: NS_WINDOW_COLLECTION_BEHAVIOR_CAN_JOIN_ALL_SPACES
                | NS_WINDOW_COLLECTION_BEHAVIOR_FULL_SCREEN_AUXILIARY
        ];
    }
}

#[cfg(target_os = "windows")]
pub fn configure_always_on_top(window: &Window) {
    use std::ffi::c_void;

    use raw_window_handle::{HasWindowHandle, RawWindowHandle};

    const HWND_TOPMOST: isize = -1;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn SetWindowPos(
            hwnd: *mut c_void,
            hwnd_insert_after: *mut c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
    }

    let Ok(handle) = HasWindowHandle::window_handle(window) else {
        return;
    };
    let RawWindowHandle::Win32(win32) = handle.as_raw() else {
        return;
    };

    unsafe {
        let _ = SetWindowPos(
            win32.hwnd.get() as *mut c_void,
            HWND_TOPMOST as *mut c_void,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub fn configure_always_on_top(_window: &Window) {}

/// Synchronizes native macOS `NSWindow` chrome (titlebar, traffic-light backdrop) with `mode`
/// so Light/Dark/System overrides match GPUI's rendered palette.
#[cfg(target_os = "macos")]
pub fn configure_window_appearance(window: &Window, mode: crate::theme::ThemeMode) {
    use std::ffi::c_char;

    use objc2::class;
    use objc2::msg_send;
    use objc2::runtime::AnyObject;
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};

    use crate::theme::ThemeMode;

    let Ok(handle) = HasWindowHandle::window_handle(window) else {
        return;
    };
    let RawWindowHandle::AppKit(appkit) = handle.as_raw() else {
        return;
    };

    unsafe {
        let ns_view = appkit.ns_view.as_ptr().cast::<AnyObject>();
        if ns_view.is_null() {
            return;
        }
        let ns_window: *mut AnyObject = msg_send![ns_view, window];
        if ns_window.is_null() {
            return;
        }
        let appearance: *mut AnyObject = match mode {
            ThemeMode::System => std::ptr::null_mut(),
            ThemeMode::Light => {
                let name_ptr = c"NSAppearanceNameAqua".as_ptr() as *const c_char;
                let ns_name: *mut AnyObject =
                    msg_send![class!(NSString), stringWithUTF8String: name_ptr];
                if ns_name.is_null() {
                    return;
                }
                msg_send![class!(NSAppearance), appearanceNamed: ns_name]
            }
            ThemeMode::Dark => {
                let name_ptr = c"NSAppearanceNameDarkAqua".as_ptr() as *const c_char;
                let ns_name: *mut AnyObject =
                    msg_send![class!(NSString), stringWithUTF8String: name_ptr];
                if ns_name.is_null() {
                    return;
                }
                msg_send![class!(NSAppearance), appearanceNamed: ns_name]
            }
        };
        let _: () = msg_send![ns_window, setAppearance: appearance];
    }
}

#[cfg(not(target_os = "macos"))]
pub fn configure_window_appearance(_window: &Window, _mode: crate::theme::ThemeMode) {}
