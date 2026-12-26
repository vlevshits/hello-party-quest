use gpui::{div, prelude::*, px, rgb, AnyElement};
use qrcode::{Color, EcLevel, QrCode};

/// Renders a crisp scannable QR code card with a 4-module quiet zone in GPUI.
pub fn render_qr_code(payload: &str, target_size_px: f32) -> AnyElement {
    let Ok(code) = QrCode::with_error_correction_level(payload.as_bytes(), EcLevel::M) else {
        return div()
            .w(px(target_size_px))
            .h(px(target_size_px))
            .flex()
            .items_center()
            .justify_center()
            .rounded_xl()
            .bg(rgb(0xffffff))
            .text_xs()
            .text_color(rgb(0x111827))
            .child("QR unavailable")
            .into_any_element();
    };

    let width = code.width();
    let quiet = 3usize;
    let total_modules = width + quiet * 2;
    let module_px = (target_size_px / total_modules as f32).floor().max(3.0);
    let inner_px = module_px * width as f32;
    let pad_px = module_px * quiet as f32;

    let mut rows = Vec::with_capacity(width);
    for y in 0..width {
        let mut cells = Vec::with_capacity(width);
        for x in 0..width {
            let is_dark = code[(x, y)] == Color::Dark;
            cells.push(
                div()
                    .w(px(module_px))
                    .h(px(module_px))
                    .flex_none()
                    .bg(if is_dark {
                        rgb(0x111827)
                    } else {
                        rgb(0xffffff)
                    }),
            );
        }
        rows.push(
            div()
                .flex()
                .flex_row()
                .h(px(module_px))
                .children(cells),
        );
    }

    div()
        .p(px(pad_px))
        .rounded_xl()
        .bg(rgb(0xffffff))
        .flex_none()
        .child(
            div()
                .w(px(inner_px))
                .h(px(inner_px))
                .flex()
                .flex_col()
                .children(rows),
        )
        .into_any_element()
}

/// Escapes special characters for standard `WIFI:T:WPA;S:...;P:...;;` QR payloads.
pub fn escape_wifi_qr_field(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        if matches!(ch, '\\' | ';' | ',' | ':' | '"') {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}
