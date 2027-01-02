use std::borrow::Cow;

use gpui::{px, svg, AnyElement, AssetSource, IntoElement, Result, Rgba, SharedString, Styled};

/// Crisp vector UI icons rendered through GPUI's native `resvg` SVG pipeline
/// (2× supersampled alpha masks with rounded stroke caps/joins) so icons look sharp
/// on both 1× non-Retina and 2× Retina displays.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UiIcon {
    TestMode,
    QrCode,
    MiniWidget,
    Settings,
    Restore,
    Plug,
    Unplug,
    Lighting,
    Wifi,
    Bluetooth,
    Refresh,
    Copy,
    Download,
    Globe,
    ArrowLeft,
    Api,
    Terminal,
    Smartphone,
    Pause,
    Play,
    Send,
    Trash,
    Check,
    Exit,
    Identify,
    Lock,
    Unlock,
    Expand,
    Sun,
    Moon,
}

impl UiIcon {
    pub const ALL: [Self; 30] = [
        Self::TestMode,
        Self::QrCode,
        Self::MiniWidget,
        Self::Settings,
        Self::Restore,
        Self::Plug,
        Self::Unplug,
        Self::Lighting,
        Self::Wifi,
        Self::Bluetooth,
        Self::Refresh,
        Self::Copy,
        Self::Download,
        Self::Globe,
        Self::ArrowLeft,
        Self::Api,
        Self::Terminal,
        Self::Smartphone,
        Self::Pause,
        Self::Play,
        Self::Send,
        Self::Trash,
        Self::Check,
        Self::Exit,
        Self::Identify,
        Self::Lock,
        Self::Unlock,
        Self::Expand,
        Self::Sun,
        Self::Moon,
    ];

    pub const fn asset_path(self) -> &'static str {
        match self {
            Self::TestMode => "icons/test_mode.svg",
            Self::QrCode => "icons/qr_code.svg",
            Self::MiniWidget => "icons/mini_widget.svg",
            Self::Settings => "icons/settings.svg",
            Self::Restore => "icons/restore.svg",
            Self::Plug => "icons/plug.svg",
            Self::Unplug => "icons/unplug.svg",
            Self::Lighting => "icons/lighting.svg",
            Self::Wifi => "icons/wifi.svg",
            Self::Bluetooth => "icons/bluetooth.svg",
            Self::Refresh => "icons/refresh.svg",
            Self::Copy => "icons/copy.svg",
            Self::Download => "icons/download.svg",
            Self::Globe => "icons/globe.svg",
            Self::ArrowLeft => "icons/arrow_left.svg",
            Self::Api => "icons/api.svg",
            Self::Terminal => "icons/terminal.svg",
            Self::Smartphone => "icons/smartphone.svg",
            Self::Pause => "icons/pause.svg",
            Self::Play => "icons/play.svg",
            Self::Send => "icons/send.svg",
            Self::Trash => "icons/trash.svg",
            Self::Check => "icons/check.svg",
            Self::Exit => "icons/exit.svg",
            Self::Identify => "icons/identify.svg",
            Self::Lock => "icons/lock.svg",
            Self::Unlock => "icons/unlock.svg",
            Self::Expand => "icons/expand.svg",
            Self::Sun => "icons/sun.svg",
            Self::Moon => "icons/moon.svg",
        }
    }

    const fn svg_bytes(self) -> &'static [u8] {
        match self {
            Self::TestMode => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.31L4.6 18.2a2 2 0 0 0 1.7 3h11.4a2 2 0 0 0 1.7-3L14 9.31V2"/><path d="M8.5 2h7"/><path d="M7 15h10"/></svg>"##,
            Self::QrCode => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14h1v1"/><path d="M14 20h1v1"/><path d="M18 18h3v3h-3z"/></svg>"##,
            Self::MiniWidget => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="#000000"/></svg>"##,
            Self::Settings => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h4"/><path d="M14 6h6"/><circle cx="11" cy="6" r="2.5"/><path d="M4 12h8"/><path d="M18 12h2"/><circle cx="15" cy="12" r="2.5"/><path d="M4 18h3"/><path d="M13 18h7"/><circle cx="10" cy="18" r="2.5"/></svg>"##,
            Self::Restore => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>"##,
            Self::Plug => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a6 6 0 0 1-12 0V8z"/></svg>"##,
            Self::Unplug => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>"##,
            Self::Lighting => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>"##,
            Self::Wifi => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r="1" fill="#000000"/></svg>"##,
            Self::Bluetooth => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 7 10 10-5 5V2l5 5L7 17"/></svg>"##,
            Self::Refresh => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>"##,
            Self::Copy => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>"##,
            Self::Download => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/></svg>"##,
            Self::Globe => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/></svg>"##,
            Self::ArrowLeft => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>"##,
            Self::Api => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/><path d="m13.5 4-3 16"/></svg>"##,
            Self::Terminal => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/></svg>"##,
            Self::Smartphone => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>"##,
            Self::Pause => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#000000"><rect x="6" y="4" width="4.5" height="16" rx="1.2"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.2"/></svg>"##,
            Self::Play => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>"##,
            Self::Send => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-11 11"/><path d="M22 2 15 22l-4-9-9-4Z"/></svg>"##,
            Self::Trash => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>"##,
            Self::Check => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>"##,
            Self::Exit => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>"##,
            Self::Identify => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="#000000"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/></svg>"##,
            Self::Lock => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2" fill="#000000"/></svg>"##,
            Self::Unlock => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.46-2"/><circle cx="12" cy="16" r="1.2" fill="#000000"/></svg>"##,
            Self::Expand => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M21 3l-7 7"/><path d="M9 21H3v-6"/><path d="M3 21l7-7"/></svg>"##,
            Self::Sun => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>"##,
            Self::Moon => br##"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>"##,
        }
    }
}

/// Embedded GPUI `AssetSource` serving all monochrome SVG icons from static memory.
pub struct IconAssets;

impl AssetSource for IconAssets {
    fn load(&self, path: &str) -> Result<Option<Cow<'static, [u8]>>> {
        let found = UiIcon::ALL
            .into_iter()
            .find(|icon| icon.asset_path() == path)
            .map(|icon| Cow::Borrowed(icon.svg_bytes()));
        Ok(found)
    }

    fn list(&self, path: &str) -> Result<Vec<SharedString>> {
        if path.is_empty() || path == "icons" || path == "icons/" {
            Ok(UiIcon::ALL
                .into_iter()
                .map(|i| SharedString::from(i.asset_path()))
                .collect())
        } else {
            Ok(Vec::new())
        }
    }
}

/// Renders `icon` at `size_px × size_px` tinted with `color` using GPUI's supersampled SVG renderer.
pub fn ui_icon(icon: UiIcon, size_px: f32, color: Rgba) -> AnyElement {
    svg()
        .path(icon.asset_path())
        .w(px(size_px))
        .h(px(size_px))
        .text_color(color)
        .flex_none()
        .into_any_element()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn all_icons_are_listed_loaded_and_well_formed_svgs() {
        let assets = IconAssets;
        let listed = assets.list("icons").expect("list icons");
        assert_eq!(listed.len(), UiIcon::ALL.len());

        let mut seen = HashSet::new();
        for icon in UiIcon::ALL {
            let path = icon.asset_path();
            assert!(seen.insert(path), "duplicate icon path: {path}");
            assert!(
                listed.iter().any(|p| p.as_ref() == path),
                "missing in list: {path}"
            );

            let bytes = assets
                .load(path)
                .expect("load result")
                .expect("icon bytes present");
            let text = std::str::from_utf8(&bytes).expect("utf8 svg");
            assert!(
                text.starts_with("<svg ") && text.ends_with("</svg>"),
                "bad wrapper: {path}"
            );
            assert!(
                text.contains("width=\"24\" height=\"24\" viewBox=\"0 0 24 24\""),
                "bad dimensions/viewBox: {path}"
            );
            assert!(
                text.contains("<path ")
                    || text.contains("<rect ")
                    || text.contains("<circle ")
                    || text.contains("<polygon "),
                "no drawable primitive: {path}"
            );
            assert!(
                text.contains("#000000"),
                "missing explicit opaque mask color: {path}"
            );
        }

        assert!(assets.load("icons/nonexistent.svg").unwrap().is_none());
        assert!(assets.list("other").unwrap().is_empty());
    }
}
