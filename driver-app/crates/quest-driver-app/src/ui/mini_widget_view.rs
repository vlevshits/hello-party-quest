use std::rc::Rc;
use std::sync::Arc;
use std::time::Duration;

use gpui::{
    AnyElement, Context, Pixels, Rgba, SharedString, Size, Timer, Window, WindowControlArea, div,
    prelude::*, px, size,
};
use quest_driver_protocol::{
    AnimationMode, BombGameState, BoxStatus, ClientCommand, DeviceKind, DeviceState, RgbColor,
    TransportState,
};

use crate::actions::SwitchToFullWindow;
use crate::i18n::{L10n, Language};
use crate::runtime::DriverRuntime;
use crate::theme::{Palette, ThemeMode};
use crate::ui::components::{DomePressHandlers, led_ring_widget, rgb_u8};
use crate::ui::icons::{ui_icon, UiIcon};
use crate::ui::prop_cards::{
    bomb_display_colors, bomb_state_meta, format_mm_ss, quest_box_state_meta,
};
use crate::window_level::{configure_always_on_top, configure_window_appearance};

const TILE_WIDTH: f32 = 108.0;
const TILE_HEIGHT: f32 = 138.0;
const TILE_GAP: f32 = 8.0;
const BODY_PADDING: f32 = 10.0;
const HEADER_HEIGHT: f32 = 30.0;
const HORIZONTAL_BREATHING_ROOM: f32 = 8.0;
const VERTICAL_BREATHING_ROOM: f32 = 6.0;

pub fn mini_widget_initial_size(device_count: usize) -> Size<Pixels> {
    if device_count == 0 {
        return size(px(260.0), px(140.0));
    }

    let cols = device_count.clamp(2, 5);
    let rows = device_count.div_ceil(cols).clamp(1, 2);
    let width = cols as f32 * TILE_WIDTH
        + (cols.saturating_sub(1) as f32) * TILE_GAP
        + BODY_PADDING * 2.0
        + HORIZONTAL_BREATHING_ROOM;
    let height = HEADER_HEIGHT
        + rows as f32 * TILE_HEIGHT
        + (rows.saturating_sub(1) as f32) * TILE_GAP
        + BODY_PADDING * 2.0
        + VERTICAL_BREATHING_ROOM;
    size(px(width), px(height))
}

fn mini_box_status_meta(dev: &DeviceState, pal: &Palette, l: L10n) -> (Rgba, &'static str) {
    let pressed = dev.status == BoxStatus::Pressed;
    let locked = dev.locked || dev.status == BoxStatus::Locked;
    let unregistered = dev.status == BoxStatus::Unregistered;
    let dot = if !dev.online {
        pal.dot_amber
    } else if pressed {
        pal.dot_blue
    } else if locked {
        pal.dot_red
    } else if unregistered {
        pal.dot_neutral
    } else {
        pal.dot_green
    };
    (dot, l.mini_status_label(dev.online, pressed, locked, unregistered))
}

fn mini_transport_label(state: TransportState, l: L10n) -> &'static str {
    match state {
        TransportState::Reconnecting => l.tr("Reconnecting", "Переподкл."),
        other => l.transport_label(other),
    }
}

/// Minimal always-on-top widget showing only button rings, animations, press/release, and status.
pub struct MiniWidgetView {
    runtime: Arc<DriverRuntime>,
    tick: u64,
    last_device_count: usize,
    applied_theme_mode: Option<ThemeMode>,
}

impl MiniWidgetView {
    pub fn new(runtime: Arc<DriverRuntime>, window: &mut Window, cx: &mut Context<Self>) -> Self {
        configure_always_on_top(window);
        let initial_mode = ThemeMode::from_config_str(&runtime.config_snapshot().theme);
        configure_window_appearance(window, initial_mode);
        cx.observe_window_appearance(window, |_, _, cx| {
            cx.notify();
        })
        .detach();
        let last_device_count = runtime.engine.snapshot().devices.len();

        let mut events_rx = runtime.engine.subscribe_events();
        cx.spawn(async move |this, cx| loop {
            Timer::after(Duration::from_millis(80)).await;
            let mut saw_event = false;
            while events_rx.try_recv().is_ok() {
                saw_event = true;
            }
            let keep_going = this.update(cx, |view, cx| {
                let snap = view.runtime.engine.snapshot();
                if !snap.devices.is_empty()
                    || saw_event
                    || snap.devices.len() != view.last_device_count
                {
                    view.tick = view.tick.wrapping_add(1);
                    cx.notify();
                }
            });

            if keep_going.is_err() {
                break;
            }
        })
        .detach();

        Self {
            runtime,
            tick: 0,
            last_device_count,
            applied_theme_mode: Some(initial_mode),
        }
    }

    fn render_tile(&self, dev: &DeviceState, test_mode: bool, pal: &Palette, l: L10n) -> AnyElement {
        match dev.kind {
            DeviceKind::ToyBomb => return self.render_toy_bomb_tile(dev, pal, l),
            DeviceKind::QuestBox => return self.render_quest_box_tile(dev, pal, l),
            _ => {}
        }
        let box_id = dev.box_id;
        let can_emulate = dev.online || test_mode;
        let (dot_color, status_label) = mini_box_status_meta(dev, pal, l);

        let rt_down = Arc::clone(&self.runtime);
        let rt_up = Arc::clone(&self.runtime);
        let dome_handlers: Option<DomePressHandlers> = can_emulate.then(|| DomePressHandlers {
            on_press_down: Rc::new(move |_, _| {
                rt_down.begin_virtual_press(box_id);
            }),
            on_press_up: Rc::new(move |_, _| {
                rt_up.end_virtual_press(box_id);
            }),
        });

        let ring_color = if dev.online {
            dev.color
        } else if pal.is_dark {
            RgbColor::new(55, 62, 74)
        } else {
            RgbColor::new(148, 160, 181)
        };
        let ring_anim = if dev.online {
            dev.animation
        } else {
            AnimationMode::Still
        };
        let ring_brightness = if dev.online { dev.brightness } else { 45 };

        let border_color = if dev.status == BoxStatus::Pressed {
            pal.accent
        } else if dev.online && (dev.locked || dev.status == BoxStatus::Locked) {
            rgb_u8(239, 68, 68, 0.55)
        } else if dev.online {
            pal.border
        } else {
            pal.border_subtle
        };

        let label = dev.name.clone().unwrap_or_else(|| match l.lang() {
            Language::En => format!("Box {box_id}"),
            Language::Ru => format!("Кнопка {box_id}"),
        });

        div()
            .id(SharedString::from(format!("mini-tile-{box_id}")))
            .w(px(TILE_WIDTH))
            .h(px(TILE_HEIGHT))
            .flex_none()
            .p_2()
            .rounded_xl()
            .bg(pal.card)
            .border_1()
            .border_color(border_color)
            .flex()
            .flex_col()
            .items_center()
            .justify_between()
            .gap_1()
            .child(led_ring_widget(
                format!("mini-ring-{box_id}"),
                84.0,
                ring_color,
                ring_anim,
                ring_brightness,
                dev.anim_param,
                dev.locked,
                dev.status == BoxStatus::Pressed,
                self.tick,
                can_emulate,
                dome_handlers,
                pal,
            ))
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .flex_col()
                    .items_center()
                    .gap_0p5()
                    .child(
                        div()
                            .w_full()
                            .overflow_hidden()
                            .whitespace_nowrap()
                            .text_center()
                            .text_xs()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(if dev.online {
                                pal.text_primary
                            } else {
                                pal.text_secondary
                            })
                            .child(label),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_center()
                            .gap_1()
                            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(dot_color))
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(status_label),
                            ),
                    ),
            )
            .into_any_element()
    }

    fn render_toy_bomb_tile(&self, dev: &DeviceState, pal: &Palette, l: L10n) -> AnyElement {
        let box_id = dev.box_id;
        let bomb = dev.bomb.clone().unwrap_or_default();
        let is_running = bomb.state == BombGameState::Running;
        let (dot_color, status_label) = if !dev.online {
            (pal.dot_amber, l.tr("Offline", "Офлайн"))
        } else {
            bomb_state_meta(bomb.state, pal, l.lang())
        };
        let dc = bomb_display_colors(bomb.state, dev.online, pal);
        let label = dev.name.clone().unwrap_or_else(|| match l.lang() {
            Language::En => format!("Bomb {box_id}"),
            Language::Ru => format!("Бомба {box_id}"),
        });
        let rt = Arc::clone(&self.runtime);

        div()
            .id(SharedString::from(format!("mini-bomb-{box_id}")))
            .w(px(TILE_WIDTH))
            .h(px(TILE_HEIGHT))
            .flex_none()
            .p_2()
            .rounded_xl()
            .bg(pal.card)
            .border_1()
            .border_color(if is_running {
                pal.dot_amber
            } else if dev.online {
                pal.border
            } else {
                pal.border_subtle
            })
            .flex()
            .flex_col()
            .items_center()
            .justify_between()
            .gap_1()
            .when(dev.online, |el| {
                el.cursor_pointer().on_click(move |_, _, _| {
                    let cmd = if is_running {
                        ClientCommand::BombStop { box_id }
                    } else {
                        ClientCommand::BombStart { box_id }
                    };
                    rt.send_operator_command(cmd);
                })
            })
            .child(
                div()
                    .w_full()
                    .h(px(78.0))
                    .rounded_lg()
                    .bg(dc.bg)
                    .border_1()
                    .border_color(dc.border)
                    .flex()
                    .flex_col()
                    .items_center()
                    .justify_center()
                    .gap_1p5()
                    .child(
                        div()
                            .text_lg()
                            .font_weight(gpui::FontWeight::BOLD)
                            .text_color(dc.digit)
                            .child(format_mm_ss(bomb.remaining_sec)),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(
                                if bomb.wire_real_intact {
                                    dc.wire_real_ok
                                } else {
                                    dc.wire_real_cut
                                },
                            ))
                            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(
                                if bomb.wire_fake_intact {
                                    dc.wire_fake_ok
                                } else {
                                    dc.wire_fake_cut
                                },
                            )),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .flex_col()
                    .items_center()
                    .gap_0p5()
                    .child(
                        div()
                            .w_full()
                            .overflow_hidden()
                            .whitespace_nowrap()
                            .text_center()
                            .text_xs()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(pal.text_primary)
                            .child(label),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_center()
                            .gap_1()
                            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(dot_color))
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(status_label),
                            ),
                    ),
            )
            .into_any_element()
    }

    fn render_quest_box_tile(&self, dev: &DeviceState, pal: &Palette, l: L10n) -> AnyElement {
        let box_id = dev.box_id;
        let qb = dev.quest_box.clone().unwrap_or_default();
        let (dot_color, status_label) = quest_box_state_meta(dev, pal, l);
        let lift_pct = ((qb.motor_pos - 200) as f32 / (21_200 - 200) as f32).clamp(0.0, 1.0);
        let label = dev.name.clone().unwrap_or_else(|| match l.lang() {
            Language::En => format!("QBox {box_id}"),
            Language::Ru => format!("Бокс {box_id}"),
        });

        div()
            .id(SharedString::from(format!("mini-qbox-{box_id}")))
            .w(px(TILE_WIDTH))
            .h(px(TILE_HEIGHT))
            .flex_none()
            .p_2()
            .rounded_xl()
            .bg(pal.card)
            .border_1()
            .border_color(if dev.online {
                pal.border
            } else {
                pal.border_subtle
            })
            .cursor_pointer()
            .on_click(|_, window, cx| {
                window.dispatch_action(Box::new(SwitchToFullWindow), cx);
            })
            .flex()
            .flex_col()
            .items_center()
            .justify_between()
            .gap_1()
            .child(
                div()
                    .w_full()
                    .h(px(78.0))
                    .p_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .flex()
                    .flex_col()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .flex_wrap()
                            .justify_center()
                            .gap_1()
                            .children((0u8..8).map(|ch| {
                                let mask = 1u8 << ch;
                                let on = (qb.locks_energized_mask & mask) != 0;
                                let cool = (qb.locks_cooldown_mask & mask) != 0;
                                div()
                                    .w(px(14.0))
                                    .h(px(10.0))
                                    .rounded_sm()
                                    .bg(if on {
                                        pal.dot_green
                                    } else if cool {
                                        pal.dot_amber
                                    } else {
                                        pal.card
                                    })
                                    .border_1()
                                    .border_color(pal.border)
                            })),
                    )
                    .child(
                        div()
                            .w_full()
                            .h(px(5.0))
                            .rounded_full()
                            .bg(pal.card)
                            .child(
                                div()
                                    .h_full()
                                    .w(gpui::relative(lift_pct))
                                    .rounded_full()
                                    .bg(pal.accent),
                            ),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .flex_col()
                    .items_center()
                    .gap_0p5()
                    .child(
                        div()
                            .w_full()
                            .overflow_hidden()
                            .whitespace_nowrap()
                            .text_center()
                            .text_xs()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(pal.text_primary)
                            .child(label),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_center()
                            .gap_1()
                            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(dot_color))
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(status_label),
                            ),
                    ),
            )
            .into_any_element()
    }
}

impl Render for MiniWidgetView {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let cfg = self.runtime.config_snapshot();
        let mode = ThemeMode::from_config_str(&cfg.theme);
        if self.applied_theme_mode != Some(mode) {
            configure_window_appearance(window, mode);
            self.applied_theme_mode = Some(mode);
        }
        let pal = Palette::resolve(mode, window.appearance());
        let l = L10n(Language::from_config_str(&cfg.language));
        let snap = self.runtime.engine.snapshot();
        let device_count = snap.devices.len();
        if device_count != self.last_device_count {
            self.last_device_count = device_count;
            window.resize(mini_widget_initial_size(device_count));
            #[cfg(target_os = "windows")]
            {
                let win_handle = window.window_handle();
                cx.spawn(async move |_, cx| {
                    Timer::after(Duration::from_millis(50)).await;
                    let _ = win_handle.update(cx, |_, window, _| {
                        configure_always_on_top(window);
                    });
                })
                .detach();
            }
        }
        let _ = cx;

        let transport_label = mini_transport_label(snap.transport.state, l);
        let hover_bg = pal.card_hover;

        let left_pad = if cfg!(target_os = "macos") {
            px(72.0)
        } else {
            px(10.0)
        };

        let header = div()
            .w_full()
            .h(px(HEADER_HEIGHT))
            .flex_none()
            .flex()
            .items_center()
            .justify_between()
            .bg(pal.header)
            .border_b_1()
            .border_color(pal.border)
            .child(
                div()
                    .flex_1()
                    .h_full()
                    .min_w(px(0.0))
                    .pl(left_pad)
                    .pr_2()
                    .flex()
                    .items_center()
                    .window_control_area(WindowControlArea::Drag)
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_secondary)
                            .whitespace_nowrap()
                            .overflow_hidden()
                            .child(transport_label),
                    ),
            )
            .child(
                div()
                    .flex_none()
                    .pr_2()
                    .flex()
                    .items_center()
                    .gap_1()
                    .child(
                        div()
                            .id("mini-switch-full")
                            .flex()
                            .items_center()
                            .gap_1()
                            .px_2()
                            .py(px(2.0))
                            .rounded_md()
                            .bg(pal.card)
                            .border_1()
                            .border_color(pal.border)
                            .hover(move |s| s.bg(hover_bg))
                            .cursor_pointer()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .on_click(|_, window, cx| {
                                window.dispatch_action(Box::new(SwitchToFullWindow), cx);
                            })
                            .child(ui_icon(UiIcon::Expand, 12.0, pal.text_primary))
                            .child(l.tr("Full", "Окно")),
                    )
                    .when(cfg!(not(target_os = "macos")), |el| {
                        el.child(
                            div()
                                .id("mini-close-win")
                                .w(px(22.0))
                                .h(px(22.0))
                                .flex()
                                .items_center()
                                .justify_center()
                                .rounded_md()
                                .bg(pal.card)
                                .border_1()
                                .border_color(pal.border)
                                .hover(move |s| s.bg(hover_bg))
                                .cursor_pointer()
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .on_click(|_, window, _| {
                                    window.remove_window();
                                })
                                .child("×"),
                        )
                    }),
            );

        let body: AnyElement = if snap.devices.is_empty() {
            div()
                .flex_1()
                .w_full()
                .flex()
                .flex_col()
                .items_center()
                .justify_center()
                .gap_1()
                .p_3()
                .child(
                    div()
                        .text_xs()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child(l.tr("No buttons", "Нет кнопок")),
                )
                .child(
                    div()
                        .text_xs()
                        .text_center()
                        .text_color(pal.text_muted)
                        .child(l.tr(
                            "Connect hub or enable Test Mode",
                            "Подключите приемник или включите тест",
                        )),
                )
                .into_any_element()
        } else {
            div()
                .id("mini-widget-scroll")
                .flex_1()
                .w_full()
                .min_h(px(0.0))
                .overflow_y_scroll()
                .overflow_x_hidden()
                .p_2p5()
                .child(
                    div()
                        .w_full()
                        .flex()
                        .flex_wrap()
                        .justify_center()
                        .gap_2()
                        .children(
                            snap.devices
                                .iter()
                                .map(|dev| self.render_tile(dev, snap.test_mode, &pal, l)),
                        ),
                )
                .into_any_element()
        };

        div()
            .flex()
            .flex_col()
            .size_full()
            .bg(pal.canvas)
            .text_color(pal.text_primary)
            .child(header)
            .child(body)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_device(online: bool, status: BoxStatus, locked: bool) -> DeviceState {
        DeviceState {
            box_id: 1,
            kind: quest_driver_protocol::DeviceKind::ButtonBox,
            capabilities: 0,
            name: None,
            source: quest_driver_protocol::DeviceSource::Physical,
            online,
            status,
            locked,
            color: RgbColor::new(0, 128, 255),
            animation: AnimationMode::Breathing,
            brightness: 200,
            anim_param: 0,
            fw_version: Some("2.0".to_string()),
            last_seen_ms: 0,
            bomb: None,
            quest_box: None,
        }
    }

    #[test]
    fn initial_size_matches_device_counts() {
        assert_eq!(mini_widget_initial_size(0), size(px(260.0), px(140.0)));
        assert_eq!(mini_widget_initial_size(1), size(px(252.0), px(194.0)));
        assert_eq!(mini_widget_initial_size(2), size(px(252.0), px(194.0)));
        assert_eq!(mini_widget_initial_size(3), size(px(368.0), px(194.0)));
        assert_eq!(mini_widget_initial_size(4), size(px(484.0), px(194.0)));
        assert_eq!(mini_widget_initial_size(5), size(px(600.0), px(194.0)));
        assert_eq!(mini_widget_initial_size(6), size(px(600.0), px(340.0)));
        assert_eq!(mini_widget_initial_size(10), size(px(600.0), px(340.0)));
    }

    #[test]
    fn status_meta_reports_expected_labels_and_colors() {
        let pal = Palette::dark();
        let en = L10n(Language::En);
        let ru = L10n(Language::Ru);

        assert_eq!(
            mini_box_status_meta(&sample_device(false, BoxStatus::Idle, false), &pal, en),
            (pal.dot_amber, "Offline")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Pressed, false), &pal, en),
            (pal.dot_blue, "Pressed")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Idle, true), &pal, en),
            (pal.dot_red, "Locked")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Locked, false), &pal, en),
            (pal.dot_red, "Locked")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Unregistered, false), &pal, en),
            (pal.dot_neutral, "Unreg.")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Idle, false), &pal, en),
            (pal.dot_green, "Unlocked")
        );
        assert_eq!(
            mini_box_status_meta(&sample_device(true, BoxStatus::Pressed, false), &pal, ru),
            (pal.dot_blue, "Нажата")
        );
    }
}
