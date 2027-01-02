use gpui::{AnyElement, Context, div, prelude::*, px};
use quest_driver_protocol::{BombGameState, BombWireKind, ClientCommand, DeviceState};

use crate::i18n::{L10n, Language};
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, primary_button_icon, section_card, status_pill,
};
use crate::ui::icons::UiIcon;
use crate::ui::prop_cards::{bomb_display_colors, bomb_state_meta, format_mm_ss};
use crate::ui::DriverAppView;

/// Parses `"MM:SS"` or plain seconds into `1..=3599`.
pub fn parse_bomb_duration_sec(raw: &str) -> Option<u16> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some((m_str, s_str)) = trimmed.split_once(':') {
        let mins = m_str.trim().parse::<u32>().ok()?;
        let secs = s_str.trim().parse::<u32>().ok()?;
        if secs >= 60 {
            return None;
        }
        let total = mins.saturating_mul(60).saturating_add(secs);
        return (1..=3599).contains(&total).then_some(total as u16);
    }
    let total = trimmed.parse::<u32>().ok()?;
    (1..=3599).contains(&total).then_some(total as u16)
}

pub fn render_toy_bomb_overview(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let bomb = dev.bomb.clone().unwrap_or_default();
    let (dot, state_label) = if !dev.online {
        (pal.dot_amber, l.tr("Connection Lost", "Нет связи"))
    } else {
        bomb_state_meta(bomb.state, pal, l.lang())
    };
    let is_running = bomb.state == BombGameState::Running;
    let progress = if bomb.duration_sec > 0 {
        (bomb.remaining_sec as f32 / bomb.duration_sec as f32).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let dc = bomb_display_colors(bomb.state, dev.online, pal);

    let hero_card = section_card(
        l.tr("Countdown Control", "Управление таймером"),
        None,
        pal,
        div()
            .flex()
            .flex_col()
            .gap_4()
            .child(
                div()
                    .w_full()
                    .px_6()
                    .py_6()
                    .rounded_xl()
                    .bg(dc.bg)
                    .border_1()
                    .border_color(dc.border)
                    .flex()
                    .flex_col()
                    .items_center()
                    .gap_3()
                    .child(status_pill(dot, state_label, pal))
                    .child(
                        div()
                            .text_3xl()
                            .font_weight(gpui::FontWeight::BOLD)
                            .text_color(dc.digit)
                            .child(format_mm_ss(bomb.remaining_sec)),
                    )
                    .child(
                        div()
                            .w_full()
                            .max_w(px(420.0))
                            .h(px(6.0))
                            .rounded_full()
                            .bg(dc.track_bg)
                            .child(
                                div()
                                    .h_full()
                                    .w(gpui::relative(progress))
                                    .rounded_full()
                                    .bg(dc.digit),
                            ),
                    )
                    .child(
                        div()
                            .text_xs()
                            .text_color(dc.subtext)
                            .child(match l.lang() {
                                Language::En => {
                                    format!("Configured duration: {}", format_mm_ss(bomb.duration_sec))
                                }
                                Language::Ru => {
                                    format!("Заданное время: {}", format_mm_ss(bomb.duration_sec))
                                }
                            }),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_2()
                    .child(primary_button_icon(
                        "bomb-detail-start",
                        if is_running {
                            UiIcon::Pause
                        } else {
                            UiIcon::Play
                        },
                        if is_running {
                            l.tr("Pause Countdown", "Пауза")
                        } else {
                            l.tr("Start / Arm", "Старт / Взвести")
                        },
                        pal,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            let cmd = if is_running {
                                ClientCommand::BombStop { box_id }
                            } else {
                                ClientCommand::BombStart { box_id }
                            };
                            v.runtime.send_operator_command(cmd);
                        }),
                    ))
                    .child(hairline_button_icon(
                        "bomb-detail-reset",
                        UiIcon::Restore,
                        l.tr("Reset", "Сбросить"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::BombReset { box_id });
                        }),
                    ))
                    .child(hairline_button_icon(
                        "bomb-detail-identify",
                        UiIcon::Identify,
                        l.tr("Identify", "Поиск"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::IdentifyDevice { box_id });
                        }),
                    ))
                    .child(hairline_button_icon(
                        "bomb-detail-refresh",
                        UiIcon::Refresh,
                        l.tr("Refresh", "Обновить"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::BombGetStatus { box_id });
                        }),
                    )),
            ),
    );

    let timer_card = section_card(
        l.tr("Timer Configuration", "Настройка времени"),
        Some(
            l.tr(
                "Persisted to ToyBomb NVS storage. Enter MM:SS or seconds (1–3599).",
                "Сохраняется в памяти ToyBomb. Введите ММ:СС или секунды (1–3599).",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_1p5()
                    .children(
                        [
                            (30u16, "30s"),
                            (60, "1m"),
                            (120, "2m"),
                            (180, "3m"),
                            (300, "5m"),
                            (600, "10m"),
                        ]
                        .into_iter()
                        .map(|(sec, label)| {
                            hairline_button(
                                format!("bomb-detail-preset-{sec}"),
                                label,
                                pal,
                                bomb.duration_sec == sec,
                                !dev.online,
                                cx.listener(move |v, _, _, cx| {
                                    v.runtime.send_operator_command(ClientCommand::BombSetTime {
                                        box_id,
                                        duration_sec: sec,
                                    });
                                    v.bomb_time_input.update(cx, |i, cx| {
                                        i.set_text(format_mm_ss(sec), cx);
                                    });
                                }),
                            )
                        }),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_1p5()
                    .children(
                        [(-60i32, "-1m"), (-15, "-15s"), (15, "+15s"), (60, "+1m")]
                            .into_iter()
                            .map(|(delta, label)| {
                                let cur = bomb.duration_sec as i32;
                                let next = (cur + delta).clamp(1, 3599) as u16;
                                hairline_button(
                                    format!("bomb-detail-delta-{delta}"),
                                    label,
                                    pal,
                                    false,
                                    !dev.online,
                                    cx.listener(move |v, _, _, cx| {
                                        v.runtime.send_operator_command(
                                            ClientCommand::BombSetTime {
                                                box_id,
                                                duration_sec: next,
                                            },
                                        );
                                        v.bomb_time_input.update(cx, |i, cx| {
                                            i.set_text(format_mm_ss(next), cx);
                                        });
                                    }),
                                )
                            }),
                    ),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(div().w(px(180.0)).child(view.bomb_time_input.clone()))
                    .child(primary_button_icon(
                        "bomb-detail-apply-time",
                        UiIcon::Check,
                        l.tr("Set Time", "Установить"),
                        pal,
                        !dev.online,
                        cx.listener(move |v, _, _, cx| {
                            let raw = v.bomb_time_input.read(cx).text();
                            if let Some(sec) = parse_bomb_duration_sec(&raw) {
                                v.runtime.send_operator_command(ClientCommand::BombSetTime {
                                    box_id,
                                    duration_sec: sec,
                                });
                                v.bomb_time_input.update(cx, |i, cx| {
                                    i.set_text(format_mm_ss(sec), cx);
                                });
                                v.set_toast(format!("Timer set to {}", format_mm_ss(sec)), cx);
                            } else {
                                v.set_toast(
                                    v.l10n().tr(
                                        "Enter MM:SS or seconds between 1 and 3599",
                                        "Введите ММ:СС или секунды от 1 до 3599",
                                    ),
                                    cx,
                                );
                            }
                        }),
                    )),
            ),
    );

    let wire_row = |title: &'static str, intact: bool, is_real: bool| {
        div()
            .flex_1()
            .min_w(px(200.0))
            .p_3()
            .rounded_lg()
            .bg(pal.surface_inset)
            .border_1()
            .border_color(if intact {
                pal.border_subtle
            } else if is_real {
                pal.dot_green
            } else {
                pal.dot_red
            })
            .flex()
            .items_center()
            .justify_between()
            .gap_2()
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_0p5()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(pal.text_primary)
                            .child(title),
                    )
                    .child(status_pill(
                        if intact {
                            if is_real { pal.dot_green } else { pal.dot_amber }
                        } else if is_real {
                            pal.dot_neutral
                        } else {
                            pal.dot_red
                        },
                        if intact {
                            l.tr("Intact", "Цел")
                        } else {
                            l.tr("Cut", "Перерезан")
                        },
                        pal,
                    )),
            )
            .when(test_mode, |el| {
                el.child(hairline_button(
                    if is_real {
                        "bomb-detail-cut-real"
                    } else {
                        "bomb-detail-cut-fake"
                    },
                    l.tr("Simulate Cut", "Перерезать"),
                    pal,
                    false,
                    !intact,
                    cx.listener(move |v, _, _, _| {
                        v.runtime
                            .send_operator_command(ClientCommand::EmulateBombWireCut {
                                box_id,
                                wire: if is_real {
                                    BombWireKind::Real
                                } else {
                                    BombWireKind::Fake
                                },
                            });
                    }),
                ))
            })
    };

    let wires_card = section_card(
        l.tr("Wire Continuity", "Провода"),
        None,
        pal,
        div()
            .flex()
            .flex_wrap()
            .gap_3()
            .child(wire_row(
                l.tr("Real Defuse Wire", "Основной провод (обезвреживание)"),
                bomb.wire_real_intact,
                true,
            ))
            .child(wire_row(
                l.tr("Fake Trap Wire", "Ловушка (взрыв)"),
                bomb.wire_fake_intact,
                false,
            )),
    );

    div()
        .id("bomb-detail-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(hero_card)
        .child(timer_card)
        .child(wires_card)
        .into_any_element()
}

