use std::f32::consts::TAU;
use std::rc::Rc;

use gpui::{
    AnyElement, App, Bounds, ClickEvent, ClipboardItem, Context, FocusHandle, Focusable,
    KeyDownEvent, Rgba, SharedString, Window, canvas, div, fill, point, prelude::*, px, size,
};
use quest_driver_protocol::{AnimationMode, RgbColor};

use crate::i18n::{L10n, Language};
use crate::theme::Palette;
use crate::ui::icons::{ui_icon, UiIcon};

pub type DomeActionHandler = Rc<dyn Fn(&mut Window, &mut App)>;

#[derive(Clone)]
pub struct DomePressHandlers {
    pub on_press_down: DomeActionHandler,
    pub on_press_up: DomeActionHandler,
}

pub type ValueChangeHandler = Rc<dyn Fn(u8, &mut Window, &mut App)>;
pub type TextSubmitHandler = Rc<dyn Fn(String, &mut Window, &mut App)>;

pub fn rgb_u8(r: u8, g: u8, b: u8, a: f32) -> Rgba {
    Rgba {
        r: r as f32 / 255.0,
        g: g as f32 / 255.0,
        b: b as f32 / 255.0,
        a,
    }
}

pub fn human_animation_name(mode: AnimationMode) -> &'static str {
    human_animation_name_l10n(mode, L10n(Language::En))
}

pub fn human_animation_name_l10n(mode: AnimationMode, l: L10n) -> &'static str {
    l.animation_name(mode)
}

pub fn ui_animation_modes() -> [AnimationMode; 10] {
    [
        AnimationMode::Breathing,
        AnimationMode::Still,
        AnimationMode::Circle,
        AnimationMode::Rainbow,
        AnimationMode::Sparkle,
        AnimationMode::Pulse,
        AnimationMode::Progress,
        AnimationMode::Strobe,
        AnimationMode::ChaseDual,
        AnimationMode::Confetti,
    ]
}

pub fn standby_color_presets() -> [(&'static str, RgbColor); 6] {
    [
        ("Blue", RgbColor::new(0, 128, 255)),
        ("Cyan", RgbColor::new(0, 210, 210)),
        ("Green", RgbColor::new(34, 197, 94)),
        ("Amber", RgbColor::new(245, 158, 11)),
        ("Red", RgbColor::new(239, 68, 68)),
        ("White", RgbColor::new(240, 244, 248)),
    ]
}

pub fn multi_color_palettes() -> [(&'static str, [RgbColor; 6]); 5] {
    [
        (
            "Classic",
            [
                RgbColor::new(0, 128, 255),
                RgbColor::new(34, 197, 94),
                RgbColor::new(245, 158, 11),
                RgbColor::new(239, 68, 68),
                RgbColor::new(0, 210, 210),
                RgbColor::new(240, 244, 248),
            ],
        ),
        (
            "Ocean",
            [
                RgbColor::new(0, 102, 255),
                RgbColor::new(0, 212, 255),
                RgbColor::new(20, 184, 166),
                RgbColor::new(52, 211, 153),
                RgbColor::new(96, 165, 250),
                RgbColor::new(210, 235, 255),
            ],
        ),
        (
            "Sunset",
            [
                RgbColor::new(255, 82, 82),
                RgbColor::new(255, 138, 0),
                RgbColor::new(255, 196, 0),
                RgbColor::new(244, 63, 94),
                RgbColor::new(250, 204, 21),
                RgbColor::new(236, 72, 153),
            ],
        ),
        (
            "Neon",
            [
                RgbColor::new(0, 245, 212),
                RgbColor::new(132, 255, 0),
                RgbColor::new(255, 0, 128),
                RgbColor::new(255, 230, 0),
                RgbColor::new(0, 140, 255),
                RgbColor::new(255, 100, 0),
            ],
        ),
        (
            "Pastel",
            [
                RgbColor::new(110, 190, 255),
                RgbColor::new(100, 235, 180),
                RgbColor::new(255, 175, 110),
                RgbColor::new(255, 130, 165),
                RgbColor::new(245, 230, 110),
                RgbColor::new(130, 230, 245),
            ],
        ),
    ]
}

fn hsv_to_rgb(h: f32, s: f32, v: f32) -> (u8, u8, u8) {
    let h6 = (h.rem_euclid(1.0)) * 6.0;
    let c = v * s;
    let x = c * (1.0 - (h6.rem_euclid(2.0) - 1.0).abs());
    let m = v - c;
    let (r1, g1, b1) = if h6 < 1.0 {
        (c, x, 0.0)
    } else if h6 < 2.0 {
        (x, c, 0.0)
    } else if h6 < 3.0 {
        (0.0, c, x)
    } else if h6 < 4.0 {
        (0.0, x, c)
    } else if h6 < 5.0 {
        (x, 0.0, c)
    } else {
        (c, 0.0, x)
    };
    (
        ((r1 + m) * 255.0).clamp(0.0, 255.0) as u8,
        ((g1 + m) * 255.0).clamp(0.0, 255.0) as u8,
        ((b1 + m) * 255.0).clamp(0.0, 255.0) as u8,
    )
}

#[allow(clippy::too_many_arguments)]
fn compute_led_dot_color(
    index: usize,
    total: usize,
    base: RgbColor,
    anim: AnimationMode,
    brightness: u8,
    anim_param: u8,
    tick: u64,
    is_dark: bool,
) -> Rgba {
    let brt = (brightness as f32 / 255.0).clamp(0.18, 1.0);
    let t = tick as f32 * 0.08;
    let speed = 0.75 + (anim_param as f32 / 255.0) * 1.8;

    let (r, g, b, intensity) = match anim {
        AnimationMode::Still => (base.r, base.g, base.b, 1.0),
        AnimationMode::Breathing => {
            let wave = 0.35 + 0.65 * (0.5 + 0.5 * (t * 2.1).sin());
            (base.r, base.g, base.b, wave)
        }
        AnimationMode::Pulse => {
            let phase = (t * speed * 1.4).rem_euclid(1.0);
            let beat1 = (-(phase - 0.16).powi(2) / 0.006).exp();
            let beat2 = 0.75 * (-(phase - 0.36).powi(2) / 0.008).exp();
            let wave = (0.18 + beat1 + beat2).clamp(0.18, 1.0);
            (base.r, base.g, base.b, wave)
        }
        AnimationMode::Circle => {
            let head = (t * speed * 14.0).rem_euclid(total as f32);
            let dist = (head - index as f32).rem_euclid(total as f32);
            let level = if dist < 6.0 {
                1.0 - (dist / 6.5) * 0.85
            } else {
                0.10
            };
            (base.r, base.g, base.b, level)
        }
        AnimationMode::ChaseDual => {
            let head1 = (t * speed * 14.0).rem_euclid(total as f32);
            let head2 = (head1 + total as f32 * 0.5).rem_euclid(total as f32);
            let d1 = (head1 - index as f32).rem_euclid(total as f32);
            let d2 = (head2 - index as f32).rem_euclid(total as f32);
            let l1 = if d1 < 5.0 { 1.0 - d1 * 0.18 } else { 0.08 };
            let l2 = if d2 < 5.0 { 1.0 - d2 * 0.18 } else { 0.08 };
            (base.r, base.g, base.b, l1.max(l2))
        }
        AnimationMode::Rainbow => {
            let hue = (index as f32 / total as f32) + t * speed * 0.25;
            let (rr, gg, bb) = hsv_to_rgb(hue, 0.9, 1.0);
            (rr, gg, bb, 0.95)
        }
        AnimationMode::Sparkle => {
            let hash = ((index as u64 ^ (tick / 2).wrapping_mul(0x9E37_79B9))
                .wrapping_mul(0xBF58_476D_1CE4_E5B9))
                >> 56;
            if hash < 24 {
                (255, 255, 255, 1.0)
            } else {
                (base.r, base.g, base.b, 0.28)
            }
        }
        AnimationMode::Progress => {
            let filled = ((anim_param as f32 / 255.0) * total as f32).round() as usize;
            if index < filled {
                (base.r, base.g, base.b, 1.0)
            } else {
                (base.r, base.g, base.b, 0.14)
            }
        }
        AnimationMode::Quadrants => {
            let mask = if anim_param & 0x0F == 0 {
                0x0F
            } else {
                anim_param & 0x0F
            };
            let quad = index / 8;
            let on = (mask & (1 << quad)) != 0;
            (base.r, base.g, base.b, if on { 1.0 } else { 0.14 })
        }
        AnimationMode::Strobe => {
            let duty = (t * speed * 8.0).rem_euclid(1.0) < 0.35;
            (base.r, base.g, base.b, if duty { 1.0 } else { 0.14 })
        }
        AnimationMode::Confetti => {
            let mix = (index as u64 ^ (tick / 3).wrapping_mul(0x9E37_79B9))
                .wrapping_mul(0xBF58_476D_1CE4_E5B9);
            let slot = (mix >> 56) % 10;
            let hue = ((mix & 0xFF) as f32 / 255.0 + (index as f32 * 0.09)).rem_euclid(1.0);
            let (rr, gg, bb) = hsv_to_rgb(hue, 0.92, 1.0);
            let level = if slot < 4 { 1.0 } else { 0.22 };
            (rr, gg, bb, level)
        }
    };

    let min_alpha = if is_dark { 0.24 } else { 0.38 };
    let alpha = (min_alpha + intensity * brt * (1.0 - min_alpha)).clamp(min_alpha, 1.0);
    rgb_u8(r, g, b, alpha)
}

/// Renders the realistic 32-LED arcade button box hardware unit via GPUI `canvas`.
#[allow(clippy::too_many_arguments)]
pub fn led_ring_widget(
    id: impl Into<SharedString>,
    size_px: f32,
    color: RgbColor,
    animation: AnimationMode,
    brightness: u8,
    anim_param: u8,
    locked: bool,
    pressed: bool,
    tick: u64,
    clickable_dome: bool,
    dome_handlers: Option<DomePressHandlers>,
    pal: &Palette,
) -> AnyElement {
    let center = size_px * 0.5;
    let ring_r = size_px * 0.345;
    let dot_d = (size_px * 0.048).clamp(3.2, 8.0);
    let total = 32usize;

    let mut dot_colors = [rgb_u8(0, 0, 0, 0.14); 32];
    for (i, slot) in dot_colors.iter_mut().enumerate() {
        *slot = compute_led_dot_color(
            i,
            total,
            color,
            animation,
            brightness,
            anim_param,
            tick,
            pal.is_dark,
        );
    }

    let is_dark = pal.is_dark;
    let led_canvas = canvas(
        |_, _, _| {},
        move |bounds, _, window, _| {
            for (i, c) in dot_colors.iter().enumerate() {
                let angle = (i as f32 / total as f32) * TAU - std::f32::consts::FRAC_PI_2;
                let cx = bounds.origin.x + px(center + ring_r * angle.cos() - dot_d * 0.5);
                let cy = bounds.origin.y + px(center + ring_r * angle.sin() - dot_d * 0.5);

                if c.a > 0.32 {
                    let glow_d = dot_d * 1.65;
                    let glow_off = (glow_d - dot_d) * 0.5;
                    let glow_color = Rgba {
                        r: c.r,
                        g: c.g,
                        b: c.b,
                        a: c.a * 0.22,
                    };
                    window.paint_quad(
                        fill(
                            Bounds {
                                origin: point(cx - px(glow_off), cy - px(glow_off)),
                                size: size(px(glow_d), px(glow_d)),
                            },
                            glow_color,
                        )
                        .corner_radii(px(glow_d * 0.5)),
                    );
                }

                window.paint_quad(
                    fill(
                        Bounds {
                            origin: point(cx, cy),
                            size: size(px(dot_d), px(dot_d)),
                        },
                        *c,
                    )
                    .corner_radii(px(dot_d * 0.5)),
                );

                // In light mode, give bright/white LED dots a hairline edge so they pop on the light channel
                if !is_dark {
                    window.paint_quad(
                        gpui::outline(
                            Bounds {
                                origin: point(cx, cy),
                                size: size(px(dot_d), px(dot_d)),
                            },
                            rgb_u8(17, 24, 39, 0.14),
                            gpui::BorderStyle::Solid,
                        )
                        .corner_radii(px(dot_d * 0.5))
                        .border_widths(px(0.5)),
                    );
                }
            }
        },
    )
    .absolute()
    .inset_0()
    .size_full();

    let dome_d = size_px * 0.43;
    let dome_offset = (size_px - dome_d) * 0.5;
    let accent = pal.accent;
    let dome_border = if pressed {
        accent
    } else if locked {
        rgb_u8(239, 68, 68, 0.7)
    } else {
        pal.border
    };

    let dome_bg = if pressed {
        if pal.is_dark {
            pal.card_hover
        } else {
            rgb_u8(226, 232, 244, 1.0)
        }
    } else {
        pal.dome_bg
    };
    let dome_inner_border = if pal.is_dark {
        rgb_u8(255, 255, 255, 0.06)
    } else {
        rgb_u8(17, 24, 39, 0.10)
    };
    let bezel_inner_border = if pal.is_dark {
        rgb_u8(255, 255, 255, 0.04)
    } else {
        rgb_u8(17, 24, 39, 0.08)
    };

    let dome_id = SharedString::from(format!("{}-dome", id.into()));
    let mut dome = div()
        .id(dome_id)
        .absolute()
        .left(px(dome_offset))
        .top(px(dome_offset))
        .w(px(dome_d))
        .h(px(dome_d))
        .rounded_full()
        .bg(dome_bg)
        .border_2()
        .border_color(dome_border)
        .flex()
        .items_center()
        .justify_center()
        .child(
            div()
                .w(px(dome_d * 0.62))
                .h(px(dome_d * 0.62))
                .rounded_full()
                .border_1()
                .border_color(dome_inner_border),
        );

    if clickable_dome {
        dome = dome
            .cursor_pointer()
            .hover(move |s| s.border_color(accent));
        if let Some(handlers) = dome_handlers {
            let on_down = handlers.on_press_down;
            let on_up = handlers.on_press_up.clone();
            let on_up_out = handlers.on_press_up;
            // Do not attach `.on_click(...)` here: in GPUI `on_click` registers after
            // `on_mouse_up`, so in reverse bubble order it would swallow `on_mouse_up`
            // and leave virtual dome holds stuck in `Pressed`. Stopping `MouseDown`
            // propagation already prevents the parent card's `on_click` from arming.
            dome = dome
                .on_mouse_down(gpui::MouseButton::Left, move |_, window, cx| {
                    cx.stop_propagation();
                    (on_down)(window, cx);
                })
                .on_mouse_up(gpui::MouseButton::Left, move |_, window, cx| {
                    cx.stop_propagation();
                    (on_up)(window, cx);
                })
                .on_mouse_up_out(gpui::MouseButton::Left, move |_, window, cx| {
                    (on_up_out)(window, cx);
                });
        }
    }

    let bezel_d = size_px * 0.80;
    let bezel_off = (size_px - bezel_d) * 0.5;

    div()
        .relative()
        .flex_none()
        .w(px(size_px))
        .h(px(size_px))
        .rounded(px((size_px * 0.21).clamp(14.0, 32.0)))
        .bg(pal.chassis_bg)
        .border_1()
        .border_color(pal.border)
        .child(
            div()
                .absolute()
                .left(px(bezel_off))
                .top(px(bezel_off))
                .w(px(bezel_d))
                .h(px(bezel_d))
                .rounded_full()
                .bg(pal.chassis_ring_bg)
                .border_1()
                .border_color(bezel_inner_border),
        )
        .child(led_canvas)
        .child(dome)
        .into_any_element()
}

/// Neutral OpenLogi pill with a 6px status dot and 1px hairline border (no colored wash walls).
pub fn status_pill(
    dot_color: Rgba,
    label: impl Into<SharedString>,
    pal: &Palette,
) -> AnyElement {
    div()
        .flex_none()
        .flex()
        .items_center()
        .gap_1p5()
        .px_2p5()
        .py(px(3.0))
        .rounded_full()
        .bg(pal.surface_inset)
        .border_1()
        .border_color(pal.border)
        .text_xs()
        .whitespace_nowrap()
        .text_color(pal.text_secondary)
        .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(dot_color))
        .child(label.into())
        .into_any_element()
}

pub fn toolbar_divider(pal: &Palette) -> AnyElement {
    div()
        .flex_none()
        .w(px(1.0))
        .h(px(18.0))
        .mx_1()
        .bg(pal.border)
        .into_any_element()
}

/// Fixed-width EN/RU switcher designed to stay anchored at the far right of headers.
pub fn locale_toggle_button(
    id: impl Into<SharedString>,
    lang: Language,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let hover_bg = pal.card_hover;
    let text_c = pal.text_primary;

    div()
        .id(id.into())
        .flex_none()
        .w(px(56.0))
        .flex()
        .items_center()
        .justify_center()
        .gap_1()
        .py(px(5.0))
        .rounded_lg()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .text_xs()
        .whitespace_nowrap()
        .font_weight(gpui::FontWeight::MEDIUM)
        .text_color(text_c)
        .cursor_pointer()
        .hover(move |s| s.bg(hover_bg))
        .on_click(on_click)
        .child(ui_icon(UiIcon::Globe, 14.0, text_c))
        .child(lang.short_label())
        .into_any_element()
}

/// Compact square button matching `locale_toggle_button` height to flip Light / Dark theme.
pub fn theme_toggle_button(
    id: impl Into<SharedString>,
    is_dark: bool,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let hover_bg = pal.card_hover;
    let text_c = pal.text_primary;
    let icon = if is_dark { UiIcon::Sun } else { UiIcon::Moon };

    div()
        .id(id.into())
        .flex_none()
        .w(px(30.0))
        .flex()
        .items_center()
        .justify_center()
        .py(px(5.0))
        .rounded_lg()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .cursor_pointer()
        .hover(move |s| s.bg(hover_bg))
        .on_click(on_click)
        .child(ui_icon(icon, 14.0, text_c))
        .into_any_element()
}

pub fn hairline_button(
    id: impl Into<SharedString>,
    label: impl Into<SharedString>,
    pal: &Palette,
    active: bool,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    hairline_button_inner(id, None, label, pal, active, disabled, on_click)
}

pub fn hairline_button_icon(
    id: impl Into<SharedString>,
    icon: UiIcon,
    label: impl Into<SharedString>,
    pal: &Palette,
    active: bool,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    hairline_button_inner(id, Some(icon), label, pal, active, disabled, on_click)
}

fn hairline_button_inner(
    id: impl Into<SharedString>,
    icon: Option<UiIcon>,
    label: impl Into<SharedString>,
    pal: &Palette,
    active: bool,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let hover_bg = pal.card_hover;
    let base_bg = if active { pal.sidebar_active_bg } else { pal.card };
    let border_c = if active { pal.accent } else { pal.border };
    let text_c = if disabled {
        pal.text_muted
    } else if active {
        pal.sidebar_active_text
    } else {
        pal.text_primary
    };

    let mut el = div()
        .id(id.into())
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .gap_1p5()
        .px_3()
        .py(px(5.0))
        .rounded_lg()
        .bg(base_bg)
        .border_1()
        .border_color(border_c)
        .text_xs()
        .whitespace_nowrap()
        .font_weight(gpui::FontWeight::MEDIUM)
        .text_color(text_c)
        .when_some(icon, |d, ic| d.child(ui_icon(ic, 14.0, text_c)))
        .child(label.into());

    if !disabled {
        el = el
            .cursor_pointer()
            .hover(move |s| s.bg(hover_bg))
            .on_click(on_click);
    }

    el.into_any_element()
}

pub fn primary_button(
    id: impl Into<SharedString>,
    label: impl Into<SharedString>,
    pal: &Palette,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    primary_button_inner(id, None, label, pal, disabled, on_click)
}

pub fn primary_button_icon(
    id: impl Into<SharedString>,
    icon: UiIcon,
    label: impl Into<SharedString>,
    pal: &Palette,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    primary_button_inner(id, Some(icon), label, pal, disabled, on_click)
}

fn primary_button_inner(
    id: impl Into<SharedString>,
    icon: Option<UiIcon>,
    label: impl Into<SharedString>,
    pal: &Palette,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let accent = pal.accent;
    let accent_hover = pal.accent_hover;
    let text_c = if disabled {
        pal.text_muted
    } else {
        rgb_u8(255, 255, 255, 1.0)
    };
    let mut el = div()
        .id(id.into())
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .gap_1p5()
        .px_3()
        .py(px(6.0))
        .rounded_lg()
        .bg(if disabled { pal.surface_inset } else { accent })
        .border_1()
        .border_color(if disabled { pal.border } else { accent })
        .text_xs()
        .whitespace_nowrap()
        .font_weight(gpui::FontWeight::SEMIBOLD)
        .text_color(text_c)
        .when_some(icon, |d, ic| d.child(ui_icon(ic, 14.0, text_c)))
        .child(label.into());

    if !disabled {
        el = el
            .cursor_pointer()
            .hover(move |s| s.bg(accent_hover))
            .on_click(on_click);
    }

    el.into_any_element()
}

pub fn toggle_switch(
    id: impl Into<SharedString>,
    checked: bool,
    pal: &Palette,
    on_toggle: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let track_bg = if checked { pal.accent } else { pal.surface_inset };
    let border_c = if checked { pal.accent } else { pal.border };
    let knob_x = if checked { 16.0 } else { 2.0 };

    div()
        .id(id.into())
        .flex_none()
        .relative()
        .w(px(34.0))
        .h(px(20.0))
        .rounded_full()
        .bg(track_bg)
        .border_1()
        .border_color(border_c)
        .cursor_pointer()
        .on_click(on_toggle)
        .child(
            div()
                .absolute()
                .top(px(2.0))
                .left(px(knob_x))
                .w(px(14.0))
                .h(px(14.0))
                .rounded_full()
                .bg(rgb_u8(255, 255, 255, 0.96)),
        )
        .into_any_element()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CardIconKind {
    Identify,
    Lock,
    Unlock,
}

/// Compact 26x26px vector icon button used for per-card quick hardware controls.
pub fn icon_action_button(
    id: impl Into<SharedString>,
    icon: CardIconKind,
    active_tint: Option<Rgba>,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let (bg_c, hover_c, border_c, icon_c) = if let Some(tint) = active_tint {
        (
            Rgba {
                r: tint.r,
                g: tint.g,
                b: tint.b,
                a: 0.18,
            },
            Rgba {
                r: tint.r,
                g: tint.g,
                b: tint.b,
                a: 0.26,
            },
            tint,
            tint,
        )
    } else {
        (pal.surface_inset, pal.card_hover, pal.border, pal.text_secondary)
    };

    let ui_ic = match icon {
        CardIconKind::Identify => UiIcon::Identify,
        CardIconKind::Lock => UiIcon::Lock,
        CardIconKind::Unlock => UiIcon::Unlock,
    };
    let glyph = ui_icon(ui_ic, 14.0, icon_c);

    div()
        .id(id.into())
        .w(px(26.0))
        .h(px(26.0))
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .rounded_md()
        .bg(bg_c)
        .border_1()
        .border_color(border_c)
        .hover(move |s| s.bg(hover_c))
        .cursor_pointer()
        .on_click(on_click)
        .child(glyph)
        .into_any_element()
}

fn value_stepper_button(
    id: impl Into<SharedString>,
    label: &'static str,
    pal: &Palette,
    disabled: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let hover_bg = pal.card_hover;
    let text_c = if disabled {
        pal.text_muted
    } else {
        pal.text_primary
    };

    let mut el = div()
        .id(id.into())
        .w(px(24.0))
        .h(px(24.0))
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .rounded_md()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .text_xs()
        .font_weight(gpui::FontWeight::MEDIUM)
        .text_color(text_c)
        .child(label);

    if !disabled {
        el = el
            .cursor_pointer()
            .hover(move |s| s.bg(hover_bg))
            .on_click(on_click);
    }

    el.into_any_element()
}

#[allow(clippy::too_many_arguments)]
pub fn value_bar_control(
    id: &str,
    label: &str,
    value: u8,
    min: u8,
    max: u8,
    display_value: String,
    pal: &Palette,
    on_change: ValueChangeHandler,
) -> AnyElement {
    let steps = 16usize;
    let span = (max as f32 - min as f32).max(1.0);
    let frac = ((value as f32 - min as f32) / span).clamp(0.0, 1.0);
    let filled_steps = (frac * steps as f32).round() as usize;

    let mut segs = Vec::with_capacity(steps);
    for idx in 0..steps {
        let seg_val = (min as f32 + ((idx + 1) as f32 / steps as f32) * span)
            .round()
            .clamp(min as f32, max as f32) as u8;
        let cb = Rc::clone(&on_change);
        let filled = idx < filled_steps;
        let seg_id = SharedString::from(format!("{id}-seg-{idx}"));
        segs.push(
            div()
                .id(seg_id)
                .flex_1()
                .min_w(px(2.0))
                .h(px(8.0))
                .rounded_sm()
                .bg(if filled { pal.accent } else { pal.card_hover })
                .border_1()
                .border_color(if filled { pal.accent } else { pal.border })
                .cursor_pointer()
                .on_click(move |_, window, cx| cb(seg_val, window, cx)),
        );
    }

    let dec_cb = Rc::clone(&on_change);
    let inc_cb = Rc::clone(&on_change);
    let step_delta = ((max - min) / 16).max(1);
    let dec_val = value.saturating_sub(step_delta).max(min);
    let inc_val = value.saturating_add(step_delta).min(max);

    div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .flex_col()
        .gap_1p5()
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .items_center()
                .justify_between()
                .child(
                    div()
                        .text_xs()
                        .font_weight(gpui::FontWeight::MEDIUM)
                        .text_color(pal.text_secondary)
                        .child(label.to_string()),
                )
                .child(
                    div()
                        .text_xs()
                        .text_color(pal.text_primary)
                        .child(display_value),
                ),
        )
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .items_center()
                .gap_1p5()
                .child(value_stepper_button(
                    format!("{id}-dec"),
                    "-",
                    pal,
                    value <= min,
                    move |_, w, cx| dec_cb(dec_val, w, cx),
                ))
                .child(
                    div()
                        .flex_1()
                        .min_w(px(0.0))
                        .flex()
                        .items_center()
                        .gap(px(2.0))
                        .children(segs),
                )
                .child(value_stepper_button(
                    format!("{id}-inc"),
                    "+",
                    pal,
                    value >= max,
                    move |_, w, cx| inc_cb(inc_val, w, cx),
                )),
        )
        .into_any_element()
}

pub fn section_card(
    title: impl Into<SharedString>,
    subtitle: Option<SharedString>,
    pal: &Palette,
    content: impl IntoElement,
) -> AnyElement {
    let mut header = div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .flex_col()
        .gap_0p5()
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .text_sm()
                .font_weight(gpui::FontWeight::SEMIBOLD)
                .text_color(pal.text_primary)
                .child(title.into()),
        );
    if let Some(sub) = subtitle {
        header = header.child(
            div()
                .w_full()
                .min_w(px(0.0))
                .text_xs()
                .text_color(pal.text_secondary)
                .child(sub),
        );
    }

    div()
        .flex_none()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .flex_col()
        .gap_3()
        .p_4()
        .rounded_xl()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .child(header)
        .child(content)
        .into_any_element()
}

pub fn kv_row(label: &str, value: impl Into<SharedString>, pal: &Palette) -> AnyElement {
    div()
        .flex_1()
        .min_w(px(0.0))
        .flex()
        .items_center()
        .gap_3()
        .py(px(3.0))
        .child(
            div()
                .w(px(164.0))
                .flex_none()
                .text_xs()
                .text_color(pal.text_muted)
                .child(label.to_string()),
        )
        .child(
            div()
                .flex_1()
                .min_w(px(0.0))
                .text_xs()
                .font_weight(gpui::FontWeight::MEDIUM)
                .text_color(pal.text_primary)
                .child(value.into()),
        )
        .into_any_element()
}

pub fn sidebar_nav_item(
    id: impl Into<SharedString>,
    label: impl Into<SharedString>,
    active: bool,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    sidebar_nav_item_inner(id, None, label, active, pal, on_click)
}

pub fn sidebar_nav_item_icon(
    id: impl Into<SharedString>,
    icon: UiIcon,
    label: impl Into<SharedString>,
    active: bool,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    sidebar_nav_item_inner(id, Some(icon), label, active, pal, on_click)
}

fn sidebar_nav_item_inner(
    id: impl Into<SharedString>,
    icon: Option<UiIcon>,
    label: impl Into<SharedString>,
    active: bool,
    pal: &Palette,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let hover_bg = if active {
        pal.sidebar_active_bg
    } else {
        pal.card_hover
    };
    let text_c = if active {
        pal.sidebar_active_text
    } else {
        pal.text_secondary
    };
    div()
        .id(id.into())
        .w_full()
        .min_w(px(0.0))
        .flex()
        .items_center()
        .gap_2()
        .px_3()
        .py(px(7.0))
        .rounded_lg()
        .bg(if active {
            pal.sidebar_active_bg
        } else {
            rgb_u8(0, 0, 0, 0.0)
        })
        .text_xs()
        .font_weight(if active {
            gpui::FontWeight::SEMIBOLD
        } else {
            gpui::FontWeight::MEDIUM
        })
        .text_color(text_c)
        .cursor_pointer()
        .hover(move |s| s.bg(hover_bg))
        .on_click(on_click)
        .when_some(icon, |d, ic| d.child(ui_icon(ic, 14.0, text_c)))
        .child(
            div()
                .flex_1()
                .min_w(px(0.0))
                .overflow_hidden()
                .whitespace_nowrap()
                .child(label.into()),
        )
        .into_any_element()
}

pub fn copy_to_clipboard(text: impl Into<String>, cx: &mut App) {
    cx.write_to_clipboard(ClipboardItem::new_string(text.into()));
}

/// Lightweight single-line text input entity supporting typing, backspace, paste (Cmd/Ctrl+V),
/// clear (Cmd/Ctrl+Backspace), and Enter submit.
pub struct InlineTextInput {
    focus_handle: FocusHandle,
    pub value: String,
    placeholder: String,
    pal: Palette,
    on_submit: Option<TextSubmitHandler>,
}

impl InlineTextInput {
    pub fn new(
        value: impl Into<String>,
        placeholder: impl Into<String>,
        pal: Palette,
        cx: &mut Context<Self>,
    ) -> Self {
        Self {
            focus_handle: cx.focus_handle(),
            value: value.into(),
            placeholder: placeholder.into(),
            pal,
            on_submit: None,
        }
    }

    pub fn set_on_submit(&mut self, cb: impl Fn(String, &mut Window, &mut App) + 'static) {
        self.on_submit = Some(Rc::new(cb));
    }

    pub fn set_palette(&mut self, pal: Palette) {
        self.pal = pal;
    }

    pub fn set_placeholder(&mut self, placeholder: impl Into<String>) {
        self.placeholder = placeholder.into();
    }

    pub fn text(&self) -> String {
        self.value.clone()
    }

    pub fn set_text(&mut self, next: String, cx: &mut Context<Self>) {
        self.value = next;
        cx.notify();
    }

    fn handle_key_down(
        &mut self,
        event: &KeyDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let ks = &event.keystroke;
        let cmd_or_ctrl = ks.modifiers.platform || ks.modifiers.control;

        if cmd_or_ctrl && ks.key.eq_ignore_ascii_case("v") {
            if let Some(item) = cx.read_from_clipboard() {
                if let Some(txt) = item.text() {
                    let clean = txt.replace(['\r', '\n'], "");
                    self.value.push_str(&clean);
                    cx.notify();
                }
            }
            return;
        }
        if cmd_or_ctrl && ks.key.eq_ignore_ascii_case("u") {
            self.value.clear();
            cx.notify();
            return;
        }

        match ks.key.as_str() {
            "backspace" => {
                if cmd_or_ctrl {
                    self.value.clear();
                } else {
                    self.value.pop();
                }
                cx.notify();
            }
            "enter" | "return" => {
                if let Some(cb) = &self.on_submit {
                    cb(self.value.clone(), window, cx);
                }
            }
            "escape" => {
                window.blur();
            }
            _ => {
                if !cmd_or_ctrl {
                    if let Some(ch) = &ks.key_char {
                        if !ch.chars().any(char::is_control) {
                            self.value.push_str(ch);
                            cx.notify();
                        }
                    } else if ks.key.chars().count() == 1 {
                        self.value.push_str(&ks.key);
                        cx.notify();
                    }
                }
            }
        }
    }
}

impl Focusable for InlineTextInput {
    fn focus_handle(&self, _cx: &App) -> FocusHandle {
        self.focus_handle.clone()
    }
}

impl Render for InlineTextInput {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let focused = self.focus_handle.is_focused(window);
        let is_empty = self.value.is_empty();
        let display = if is_empty {
            self.placeholder.clone()
        } else {
            self.value.clone()
        };

        div()
            .id("inline-text-input")
            .track_focus(&self.focus_handle)
            .flex()
            .items_center()
            .flex_1()
            .min_w(px(120.0))
            .px_2p5()
            .py(px(6.0))
            .rounded_lg()
            .bg(self.pal.surface_inset)
            .border_1()
            .border_color(if focused {
                self.pal.accent
            } else {
                self.pal.border
            })
            .text_xs()
            .text_color(if is_empty {
                self.pal.text_muted
            } else {
                self.pal.text_primary
            })
            .cursor_text()
            .on_mouse_down(gpui::MouseButton::Left, cx.listener(|this, _, window, _| {
                this.focus_handle.focus(window);
            }))
            .on_key_down(cx.listener(Self::handle_key_down))
            .child(display)
    }
}
