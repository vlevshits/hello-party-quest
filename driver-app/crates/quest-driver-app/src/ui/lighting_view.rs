use std::rc::Rc;
use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{AnimationMode, ClientCommand, RgbColor, StateSnapshot};

use crate::i18n::Language;
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, human_animation_name_l10n, led_ring_widget,
    multi_color_palettes, rgb_u8, section_card, standby_color_presets, ui_animation_modes,
    value_bar_control,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

fn apply_multi_palette(
    runtime: &Arc<crate::runtime::DriverRuntime>,
    devices: &[quest_driver_protocol::DeviceState],
    colors: &[RgbColor; 6],
    animation: AnimationMode,
) {
    for dev in devices {
        let idx = (dev.box_id.saturating_sub(1) as usize) % colors.len();
        runtime.send_operator_command(ClientCommand::ConfigBox {
            box_id: dev.box_id,
            color: colors[idx],
            animation,
            locked: None,
        });
    }
}

pub fn render_lighting_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let sample = snap.devices.first().cloned();
    let active_anim = sample
        .as_ref()
        .map(|d| d.animation)
        .unwrap_or(AnimationMode::Breathing);
    let active_color = sample
        .as_ref()
        .map(|d| d.color)
        .unwrap_or_else(|| RgbColor::new(0, 128, 255));
    let active_brightness = sample.as_ref().map(|d| d.brightness).unwrap_or(200);
    let active_param = sample.as_ref().map(|d| d.anim_param).unwrap_or(120);
    let connected = !snap.devices.is_empty();
    let paused = snap.paused;

    let preview_panel = div()
        .w(px(260.0))
        .flex_none()
        .p_5()
        .rounded_xl()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .flex()
        .flex_col()
        .items_center()
        .gap_3()
        .child(led_ring_widget(
            "global-lighting-preview",
            200.0,
            active_color,
            active_anim,
            active_brightness,
            active_param,
            false,
            false,
            view.tick,
            false,
            None,
            pal,
        ))
        .child(
            div()
                .flex()
                .flex_col()
                .items_center()
                .gap_0p5()
                .child(
                    div()
                        .text_sm()
                        .text_center()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child(human_animation_name_l10n(active_anim, l)),
                )
                .child(
                    div()
                        .text_xs()
                        .text_color(pal.text_secondary)
                        .child(match l.lang() {
                            Language::En => format!("{} connected boxes", snap.devices.len()),
                            Language::Ru => {
                                format!("Подключено: {}", l.plural_boxes(snap.devices.len()))
                            }
                        }),
                ),
        );

    let mode_grid = div()
        .flex()
        .flex_wrap()
        .gap_2()
        .children(ui_animation_modes().into_iter().map(|mode| {
            let selected = mode == active_anim;
            hairline_button(
                format!("anim-{}", mode.as_firmware_str()),
                human_animation_name_l10n(mode, l),
                pal,
                selected,
                !connected,
                cx.listener(move |v, _, _, _| {
                    v.runtime
                        .send_operator_command(ClientCommand::SetAnimationAll { animation: mode });
                    if mode == AnimationMode::Progress && active_param == 0 {
                        v.runtime.send_operator_command(ClientCommand::SetParam {
                            param: 128,
                            box_id: None,
                        });
                    }
                }),
            )
        }));

    let param_section: Option<AnyElement> = match active_anim {
        AnimationMode::Still => None,
        AnimationMode::Progress => {
            let rt = Arc::clone(&view.runtime);
            let pct = ((active_param as f32 / 255.0) * 100.0).round() as u8;
            Some(value_bar_control(
                "global-param",
                l.tr("Fill level", "Заполнение"),
                active_param,
                0,
                255,
                format!("{pct}%"),
                pal,
                Rc::new(move |val, _, _| {
                    rt.send_operator_command(ClientCommand::SetParam {
                        param: val,
                        box_id: None,
                    });
                }),
            ))
        }
        _ => {
            let rt = Arc::clone(&view.runtime);
            Some(value_bar_control(
                "global-param",
                l.tr("Animation speed", "Скорость анимации"),
                active_param,
                0,
                255,
                active_param.to_string(),
                pal,
                Rc::new(move |val, _, _| {
                    rt.send_operator_command(ClientCommand::SetParam {
                        param: val,
                        box_id: None,
                    });
                }),
            ))
        }
    };

    let rt_brt = Arc::clone(&view.runtime);
    let brt_bar = value_bar_control(
        "global-brightness",
        l.tr("Global brightness", "Общая яркость"),
        active_brightness,
        1,
        255,
        format!("{}%", ((active_brightness as f32 / 255.0) * 100.0).round() as u8),
        pal,
        Rc::new(move |val, _, _| {
            rt_brt.send_operator_command(ClientCommand::SetBrightness {
                brightness: val,
                box_id: None,
            });
        }),
    );

    let mode_card = section_card(
        l.tr("Animation mode", "Режим подсветки"),
        Some(
            l.tr(
                "Applies to physical and virtual Button Boxes only (not ToyBomb, QuestBox, or Phone Buttons).",
                "Применяется только к физическим и виртуальным кнопкам (не к ToyBomb, QuestBox или смартфонам).",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_4()
            .child(mode_grid)
            .when_some(param_section, |el, p| el.child(p))
            .child(brt_bar),
    );

    let palettes = multi_color_palettes();

    let solid_color = sample
        .as_ref()
        .map(|d| d.color)
        .unwrap_or(view.standby_solid_color);
    let is_multi = view.active_palette_preset == Some("Multi");
    let is_solid = view.active_palette_preset == Some("Solid");
    let selected_multi = view.selected_multi_palette;
    let boxes_for_multi = snap.devices.clone();
    let rt_sr = Arc::clone(&view.runtime);
    let rt_sg = Arc::clone(&view.runtime);
    let rt_sb = Arc::clone(&view.runtime);

    let standby_card = section_card(
        l.tr("Standby palette", "Палитра ожидания"),
        Some(
            l.tr(
                "Default idle colors saved for all boxes when games release control.",
                "Цвета кнопок по умолчанию в режиме ожидания.",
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
                    .items_center()
                    .gap_2()
                    .child(hairline_button(
                        "pal-Multi",
                        l.tr("Multi", "Мульти"),
                        pal,
                        is_multi,
                        !connected,
                        cx.listener(move |v, _, _, cx| {
                            v.active_palette_preset = Some("Multi");
                            let colors = palettes
                                .iter()
                                .find(|(n, _)| *n == v.selected_multi_palette)
                                .map(|(_, c)| *c)
                                .unwrap_or(palettes[0].1);
                            apply_multi_palette(&v.runtime, &boxes_for_multi, &colors, active_anim);
                            cx.notify();
                        }),
                    ))
                    .child(hairline_button(
                        "pal-Solid",
                        l.tr("Solid", "Один цвет"),
                        pal,
                        is_solid,
                        !connected,
                        cx.listener(move |v, _, _, cx| {
                            v.active_palette_preset = Some("Solid");
                            v.runtime.send_operator_command(ClientCommand::ConfigAll {
                                color: v.standby_solid_color,
                                animation: active_anim,
                                locked: None,
                            });
                            cx.notify();
                        }),
                    ))
                    .child(hairline_button(
                        "pal-Off",
                        l.tr("Off", "Выкл"),
                        pal,
                        view.active_palette_preset == Some("Off"),
                        !connected,
                        cx.listener(move |v, _, _, cx| {
                            v.active_palette_preset = Some("Off");
                            v.runtime.send_operator_command(ClientCommand::ConfigAll {
                                color: RgbColor::new(0, 0, 0),
                                animation: active_anim,
                                locked: None,
                            });
                            cx.notify();
                        }),
                    )),
            )
            .when(is_multi, |el| {
                el.child(
                    div()
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
                        .flex_wrap()
                        .gap_2()
                        .children(palettes.into_iter().map(|(name, colors)| {
                            let active = selected_multi == name;
                            let boxes = snap.devices.clone();
                            let hover_bg = pal.card_hover;
                            div()
                                .id(SharedString::from(format!("multi-pal-{name}")))
                                .flex_none()
                                .flex()
                                .flex_col()
                                .gap_1p5()
                                .px_3()
                                .py_2()
                                .rounded_lg()
                                .bg(if active {
                                    pal.sidebar_active_bg
                                } else {
                                    pal.surface_inset
                                })
                                .border_1()
                                .border_color(if active {
                                    pal.accent
                                } else {
                                    pal.border
                                })
                                .when(connected, |b| {
                                    b.cursor_pointer()
                                        .hover(move |s| s.bg(hover_bg))
                                        .on_click(cx.listener(move |v, _, _, cx| {
                                            v.active_palette_preset = Some("Multi");
                                            v.selected_multi_palette = name;
                                            apply_multi_palette(&v.runtime, &boxes, &colors, active_anim);
                                            cx.notify();
                                        }))
                                })
                                .child(
                                    div()
                                        .text_xs()
                                        .font_weight(if active {
                                            gpui::FontWeight::SEMIBOLD
                                        } else {
                                            gpui::FontWeight::MEDIUM
                                        })
                                        .text_color(if active {
                                            pal.sidebar_active_text
                                        } else {
                                            pal.text_primary
                                        })
                                        .child(l.palette_name(name)),
                                )
                                .child(
                                    div()
                                        .flex()
                                        .items_center()
                                        .gap_1()
                                        .children(colors.into_iter().map(|c| {
                                            div()
                                                .w(px(10.0))
                                                .h(px(10.0))
                                                .rounded_full()
                                                .bg(rgb_u8(c.r, c.g, c.b, 1.0))
                                        })),
                                )
                        })),
                )
            })
            .when(is_solid, |el| {
                el.child(
                    div()
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
                        .flex_col()
                        .gap_3()
                        .child(
                            div().flex().flex_wrap().gap_2().children(
                                standby_color_presets().into_iter().map(|(name, preset)| {
                                    let selected = solid_color == preset;
                                    div()
                                        .id(SharedString::from(format!("solid-preset-{name}")))
                                        .w(px(28.0))
                                        .h(px(28.0))
                                        .rounded_lg()
                                        .bg(rgb_u8(preset.r, preset.g, preset.b, 1.0))
                                        .border_2()
                                        .border_color(if selected {
                                            pal.text_primary
                                        } else {
                                            pal.border
                                        })
                                        .cursor_pointer()
                                        .on_click(cx.listener(move |v, _, _, cx| {
                                            v.standby_solid_color = preset;
                                            v.runtime.send_operator_command(ClientCommand::ConfigAll {
                                                color: preset,
                                                animation: active_anim,
                                                locked: None,
                                            });
                                            cx.notify();
                                        }))
                                }),
                            ),
                        )
                        .child(
                            div()
                                .flex()
                                .gap_3()
                                .child(div().flex_1().min_w(px(0.0)).child(value_bar_control(
                                    "solid-r",
                                    l.tr("Red", "Красный"),
                                    solid_color.r,
                                    0,
                                    255,
                                    solid_color.r.to_string(),
                                    pal,
                                    Rc::new(move |val, _, _| {
                                        rt_sr.send_operator_command(ClientCommand::ConfigAll {
                                            color: RgbColor::new(val, solid_color.g, solid_color.b),
                                            animation: active_anim,
                                            locked: None,
                                        });
                                    }),
                                )))
                                .child(div().flex_1().min_w(px(0.0)).child(value_bar_control(
                                    "solid-g",
                                    l.tr("Green", "Зелёный"),
                                    solid_color.g,
                                    0,
                                    255,
                                    solid_color.g.to_string(),
                                    pal,
                                    Rc::new(move |val, _, _| {
                                        rt_sg.send_operator_command(ClientCommand::ConfigAll {
                                            color: RgbColor::new(solid_color.r, val, solid_color.b),
                                            animation: active_anim,
                                            locked: None,
                                        });
                                    }),
                                )))
                                .child(div().flex_1().min_w(px(0.0)).child(value_bar_control(
                                    "solid-b",
                                    l.tr("Blue", "Синий"),
                                    solid_color.b,
                                    0,
                                    255,
                                    solid_color.b.to_string(),
                                    pal,
                                    Rc::new(move |val, _, _| {
                                        rt_sb.send_operator_command(ClientCommand::ConfigAll {
                                            color: RgbColor::new(solid_color.r, solid_color.g, val),
                                            animation: active_anim,
                                            locked: None,
                                        });
                                    }),
                                ))),
                        ),
                )
            }),
    );

    let quick_actions_card = section_card(
        l.tr("Quick actions", "Быстрые действия"),
        Some(
            l.tr(
                "Preview ready, active, locked, paused, or standby states across all boxes.",
                "Проверка состояний «Готово», «Старт», «Блок», «Пауза» и ожидания на всех кнопках.",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_wrap()
            .gap_2()
            .child(hairline_button_icon(
                "qa-ready",
                UiIcon::Play,
                l.tr("Ready Stage", "Этап «Готово»"),
                pal,
                false,
                !connected,
                cx.listener(|v, _, _, _| {
                    v.runtime
                        .send_operator_command(ClientCommand::StageReady { color: None });
                }),
            ))
            .child(hairline_button_icon(
                "qa-go",
                UiIcon::Play,
                l.tr("Go Stage", "Этап «Старт»"),
                pal,
                false,
                !connected,
                cx.listener(|v, _, _, _| {
                    v.runtime
                        .send_operator_command(ClientCommand::StageGo { color: None });
                }),
            ))
            .child(hairline_button_icon(
                "qa-lock-all",
                UiIcon::Lock,
                l.tr("Lock All", "Заблокировать все"),
                pal,
                false,
                !connected,
                cx.listener(|v, _, _, _| {
                    v.runtime.send_operator_command(ClientCommand::LockAll);
                }),
            ))
            .child(hairline_button_icon(
                "qa-unlock-all",
                UiIcon::Unlock,
                l.tr("Unlock All", "Разблокировать все"),
                pal,
                false,
                !connected,
                cx.listener(|v, _, _, _| {
                    v.runtime.send_operator_command(ClientCommand::UnlockAll);
                }),
            ))
            .child(hairline_button_icon(
                "qa-pause",
                if snap.paused { UiIcon::Play } else { UiIcon::Pause },
                if snap.paused {
                    l.tr("Resume All", "Возобновить все")
                } else {
                    l.tr("Pause All", "Пауза всех")
                },
                pal,
                snap.paused,
                !connected,
                cx.listener(move |v, _, _, _| {
                    let cmd = if paused {
                        ClientCommand::ResumeAll
                    } else {
                        ClientCommand::PauseAll
                    };
                    v.runtime.send_operator_command(cmd);
                }),
            ))
            .child(hairline_button_icon(
                "qa-standby",
                UiIcon::Restore,
                l.tr("Restore Standby", "Сброс в ожидание"),
                pal,
                false,
                !connected,
                cx.listener(|v, _, _, _| {
                    v.runtime.send_operator_command(ClientCommand::RestoreStandby);
                }),
            )),
    );

    let _ = rgb_u8(0, 0, 0, 0.0);

    div()
        .id("lighting-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .gap_4()
                .items_start()
                .child(preview_panel)
                .child(div().flex_1().min_w(px(0.0)).child(mode_card)),
        )
        .child(standby_card)
        .child(quick_actions_card)
        .into_any_element()
}
