use gpui::{
    canvas, div, fill, outline, point, prelude::*, px, rgb, size, AnyElement, BorderStyle, Bounds,
};
use qrcode::{Color, EcLevel, QrCode};

/// Renders a crisp scannable QR code card via a single GPUI `canvas` element
/// with a 3-module quiet zone (avoids 1,000+ nested flex div nodes in Taffy).
pub fn render_qr_code(payload: &str, target_size_px: f32) -> AnyElement {
    let Ok(code) = QrCode::with_error_correction_level(payload.as_bytes(), EcLevel::M) else {
        return div()
            .flex_none()
            .w(px(target_size_px))
            .h(px(target_size_px))
            .flex()
            .items_center()
            .justify_center()
            .rounded_xl()
            .bg(rgb(0xffffff))
            .border_1()
            .border_color(rgb(0xd6dce8))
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
    let outer_px = inner_px + pad_px * 2.0;

    let mut dark_modules: Vec<(usize, usize)> = Vec::with_capacity((width * width) / 2);
    for y in 0..width {
        for x in 0..width {
            if code[(x, y)] == Color::Dark {
                dark_modules.push((x, y));
            }
        }
    }

    canvas(
        |_, _, _| {},
        move |bounds, _, window, _| {
            let outer_bounds = Bounds {
                origin: bounds.origin,
                size: size(px(outer_px), px(outer_px)),
            };
            window.paint_quad(fill(outer_bounds, rgb(0xffffff)).corner_radii(px(10.0)));
            window.paint_quad(
                outline(outer_bounds, rgb(0xd6dce8), BorderStyle::Solid)
                    .corner_radii(px(10.0))
                    .border_widths(px(1.0)),
            );

            let dark = rgb(0x111827);
            for &(x, y) in &dark_modules {
                let mx = bounds.origin.x + px(pad_px + x as f32 * module_px);
                let my = bounds.origin.y + px(pad_px + y as f32 * module_px);
                window.paint_quad(fill(
                    Bounds {
                        origin: point(mx, my),
                        size: size(px(module_px), px(module_px)),
                    },
                    dark,
                ));
            }
        },
    )
    .w(px(outer_px))
    .h(px(outer_px))
    .flex_none()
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
