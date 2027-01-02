use std::rc::Rc;
use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{ClientCommand, DeviceState, QuestBoxLedMode, RgbColor};

use crate::i18n::L10n;
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, primary_button_icon, rgb_u8, section_card,
    standby_color_presets, status_pill, value_bar_control,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

const MOTOR_BOTTOM_POS: i32 = 200;
const MOTOR_TOP_POS: i32 = 21_200;

pub fn render_quest_box_overview(
    view: &mut DriverAppView,
    dev: &DeviceState,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let qb = dev.quest_box.clone().unwrap_or_default();
    let pulse_ms = view.qbox_lock_pulse_ms;
    let step_size = view.qbox_motor_step_size;
    let lift_pct = ((qb.motor_pos - MOTOR_BOTTOM_POS) as f32
        / (MOTOR_TOP_POS - MOTOR_BOTTOM_POS) as f32)
        .clamp(0.0, 1.0);

    let locks_card = section_card(
        l.tr("8-Channel Lock Controller", "Контроллер 8 замков"),
        Some(
            l.tr(
                "Thermal & power safe: sequential pulses with firmware cooldown protection (max 800 ms).",
                "Безопасное последовательное открытие с ограничением импульса (до 800 мс).",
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
                    .justify_between()
                    .gap_2()
                    .child(status_pill(
                        if qb.sequence_running || qb.locks_energized_mask != 0 {
                            pal.dot_amber
                        } else {
                            pal.dot_green
                        },
                        if qb.sequence_running {
                            l.tr("Sequencing...", "Последовательное открытие...")
                        } else if qb.locks_energized_mask != 0 {
                            l.tr("Lock Pulsing", "Импульс активен")
                        } else {
                            l.tr("All Locked", "Все закрыты")
                        },
                        pal,
                    ))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1()
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_muted)
                                    .child(l.tr("Pulse:", "Импульс:")),
                            )
                            .children([250u16, 500, 800].into_iter().map(|ms| {
                                hairline_button(
                                    format!("qbox-pulse-dur-{ms}"),
                                    format!("{ms} ms"),
                                    pal,
                                    pulse_ms == ms,
                                    false,
                                    cx.listener(move |v, _, _, cx| {
                                        v.qbox_lock_pulse_ms = ms;
                                        cx.notify();
                                    }),
                                )
                            })),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_2()
                    .children((0u8..8).map(|ch| {
                        let mask = 1u8 << ch;
                        let energized = (qb.locks_energized_mask & mask) != 0;
                        let cooldown = (qb.locks_cooldown_mask & mask) != 0;
                        div().w(px(112.0)).child(hairline_button_icon(
                            format!("qbox-ov-lock-{ch}"),
                            if energized {
                                UiIcon::Unlock
                            } else {
                                UiIcon::Lock
                            },
                            format!("{} {}", l.tr("Lock", "Замок"), ch + 1),
                            pal,
                            energized,
                            !dev.online || cooldown,
                            cx.listener(move |v, _, _, _| {
                                v.runtime.send_operator_command(
                                    ClientCommand::QuestBoxUnlockPulse {
                                        box_id,
                                        mask,
                                        duration_ms: Some(pulse_ms),
                                    },
                                );
                            }),
                        ))
                    })),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_2()
                    .child(primary_button_icon(
                        "qbox-ov-seq-all",
                        UiIcon::Unlock,
                        l.tr("Unlock All Doors (Sequentially)", "Открыть все по очереди"),
                        pal,
                        !dev.online || qb.sequence_running,
                        cx.listener(move |v, _, _, _| {
                            v.runtime.send_operator_command(
                                ClientCommand::QuestBoxUnlockSequence {
                                    box_id,
                                    mask: Some(0xFF),
                                    pulse_ms: Some(pulse_ms),
                                    interval_ms: None,
                                },
                            );
                        }),
                    ))
                    .child(hairline_button_icon(
                        "qbox-ov-lock-all",
                        UiIcon::Lock,
                        l.tr("Lock All", "Закрыть все"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxLockAll { box_id });
                        }),
                    )),
            ),
    );

    let motor_card = section_card(
        l.tr("NEMA 17 Stepper Lift", "Шаговый подъёмник (NEMA 17)"),
        None,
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
                    .justify_between()
                    .gap_2()
                    .child(status_pill(
                        if qb.motor_homing || qb.motor_moving {
                            pal.dot_blue
                        } else if qb.motor_calibrated {
                            pal.dot_green
                        } else {
                            pal.dot_neutral
                        },
                        if qb.motor_homing {
                            l.tr("Homing...", "Калибровка...")
                        } else if qb.motor_moving {
                            l.tr("Moving...", "Движение...")
                        } else if qb.motor_calibrated {
                            l.tr("Calibrated", "Откалиброван")
                        } else {
                            l.tr("Uncalibrated", "Не откалиброван")
                        },
                        pal,
                    ))
                    .child(status_pill(
                        if qb.limit_switch {
                            pal.dot_amber
                        } else {
                            pal.dot_neutral
                        },
                        if qb.limit_switch {
                            l.tr("Limit Switch: Triggered", "Концевик: Нажат")
                        } else {
                            l.tr("Limit Switch: Open", "Концевик: Открыт")
                        },
                        pal,
                    )),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1p5()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_between()
                            .text_xs()
                            .child(
                                div()
                                    .text_color(pal.text_secondary)
                                    .child(l.tr("Current Position", "Текущая позиция")),
                            )
                            .child(
                                div()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child(format!("{} steps", qb.motor_pos)),
                            ),
                    )
                    .child(
                        div()
                            .w_full()
                            .h(px(8.0))
                            .rounded_full()
                            .bg(pal.surface_inset)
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
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_1p5()
                    .child(
                        div()
                            .text_xs()
                            .text_color(pal.text_muted)
                            .child(l.tr("Step:", "Шаг:")),
                    )
                    .children([100i32, 500, 2000].into_iter().map(|s| {
                        hairline_button(
                            format!("qbox-step-{s}"),
                            format!("{s}"),
                            pal,
                            step_size == s,
                            false,
                            cx.listener(move |v, _, _, cx| {
                                v.qbox_motor_step_size = s;
                                cx.notify();
                            }),
                        )
                    })),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_2()
                    .child(hairline_button(
                        "qbox-ov-home",
                        l.tr("Home", "Домой"),
                        pal,
                        qb.motor_homing,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorHome { box_id });
                        }),
                    ))
                    .child(hairline_button(
                        "qbox-ov-down",
                        format!("-{step_size}"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorMove {
                                    box_id,
                                    steps: -step_size,
                                });
                        }),
                    ))
                    .child(hairline_button(
                        "qbox-ov-up",
                        format!("+{step_size}"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorMove {
                                    box_id,
                                    steps: step_size,
                                });
                        }),
                    ))
                    .child(hairline_button(
                        "qbox-ov-bot",
                        l.tr("Bottom (200)", "Низ (200)"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorMoveTo {
                                    box_id,
                                    position: MOTOR_BOTTOM_POS,
                                });
                        }),
                    ))
                    .child(hairline_button(
                        "qbox-ov-top",
                        l.tr("Top (21200)", "Верх (21200)"),
                        pal,
                        false,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorMoveTo {
                                    box_id,
                                    position: MOTOR_TOP_POS,
                                });
                        }),
                    ))
                    .child(primary_button_icon(
                        "qbox-ov-stop",
                        UiIcon::Pause,
                        l.tr("Emergency Stop", "Стоп"),
                        pal,
                        !dev.online,
                        cx.listener(move |v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::QuestBoxMotorStop { box_id });
                        }),
                    )),
            ),
    );

    let cur_rgb = qb.led_color;
    let rt_r = Arc::clone(&view.runtime);
    let rt_g = Arc::clone(&view.runtime);
    let rt_b = Arc::clone(&view.runtime);
    let led_card = section_card(
        l.tr("NeoPixel Ring LED", "Подсветка NeoPixel"),
        None,
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_1p5()
                    .children(
                        [
                            (QuestBoxLedMode::Breathe, l.tr("Breathe", "Дыхание")),
                            (QuestBoxLedMode::Unlocked, l.tr("Unlocked", "Открыто")),
                            (QuestBoxLedMode::Denied, l.tr("Denied", "Отказ")),
                            (QuestBoxLedMode::Moving, l.tr("Moving", "Движение")),
                            (QuestBoxLedMode::Calibrating, l.tr("Calibrating", "Калибровка")),
                            (QuestBoxLedMode::Solid, l.tr("Solid", "Сплошной")),
                        ]
                        .into_iter()
                        .map(|(mode, label)| {
                            hairline_button(
                                format!("qbox-ov-led-{mode:?}"),
                                label,
                                pal,
                                qb.led_mode == mode,
                                !dev.online,
                                cx.listener(move |v, _, _, _| {
                                    v.runtime.send_operator_command(ClientCommand::QuestBoxSetLed {
                                        box_id,
                                        mode,
                                        color: (mode == QuestBoxLedMode::Solid).then_some(cur_rgb),
                                        duration_ms: None,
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
                    .gap_2()
                    .children(standby_color_presets().into_iter().map(|(name, preset)| {
                        let selected =
                            qb.led_mode == QuestBoxLedMode::Solid && cur_rgb == preset;
                        div()
                            .id(SharedString::from(format!("qbox-led-swatch-{name}")))
                            .w(px(28.0))
                            .h(px(28.0))
                            .rounded_lg()
                            .bg(rgb_u8(preset.r, preset.g, preset.b, 1.0))
                            .border_2()
                            .border_color(if selected { pal.text_primary } else { pal.border })
                            .cursor_pointer()
                            .on_click(cx.listener(move |v, _, _, _| {
                                v.runtime.send_operator_command(ClientCommand::QuestBoxSetLed {
                                    box_id,
                                    mode: QuestBoxLedMode::Solid,
                                    color: Some(preset),
                                    duration_ms: None,
                                });
                            }))
                    })),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(value_bar_control(
                        "qbox-led-r",
                        l.tr("Red", "Красный"),
                        cur_rgb.r,
                        0,
                        255,
                        cur_rgb.r.to_string(),
                        pal,
                        Rc::new(move |val, _, _| {
                            rt_r.send_operator_command(ClientCommand::QuestBoxSetLed {
                                box_id,
                                mode: QuestBoxLedMode::Solid,
                                color: Some(RgbColor::new(val, cur_rgb.g, cur_rgb.b)),
                                duration_ms: None,
                            });
                        }),
                    ))
                    .child(value_bar_control(
                        "qbox-led-g",
                        l.tr("Green", "Зелёный"),
                        cur_rgb.g,
                        0,
                        255,
                        cur_rgb.g.to_string(),
                        pal,
                        Rc::new(move |val, _, _| {
                            rt_g.send_operator_command(ClientCommand::QuestBoxSetLed {
                                box_id,
                                mode: QuestBoxLedMode::Solid,
                                color: Some(RgbColor::new(cur_rgb.r, val, cur_rgb.b)),
                                duration_ms: None,
                            });
                        }),
                    ))
                    .child(value_bar_control(
                        "qbox-led-b",
                        l.tr("Blue", "Синий"),
                        cur_rgb.b,
                        0,
                        255,
                        cur_rgb.b.to_string(),
                        pal,
                        Rc::new(move |val, _, _| {
                            rt_b.send_operator_command(ClientCommand::QuestBoxSetLed {
                                box_id,
                                mode: QuestBoxLedMode::Solid,
                                color: Some(RgbColor::new(cur_rgb.r, cur_rgb.g, val)),
                                duration_ms: None,
                            });
                        }),
                    )),
            ),
    );

    div()
        .id("qbox-overview-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(locks_card)
        .child(motor_card)
        .child(led_card)
        .into_any_element()
}

