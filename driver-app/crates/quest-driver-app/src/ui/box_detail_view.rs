use std::rc::Rc;
use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceKind, DeviceSource, DeviceState,
    EmulateEventKind, RgbColor, StateSnapshot,
};

use crate::i18n::{L10n, Language};
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, human_animation_name_l10n, kv_row, led_ring_widget,
    locale_toggle_button, primary_button_icon, rgb_u8, section_card, sidebar_nav_item_icon,
    standby_color_presets, status_pill, theme_toggle_button, toolbar_divider, value_bar_control,
    DomePressHandlers,
};
use crate::ui::icons::UiIcon;
use crate::ui::prop_cards::{bomb_state_meta, quest_box_state_meta};
use crate::ui::quest_box_detail_view::render_quest_box_overview;
use crate::ui::quest_box_rfid_view::render_quest_box_rfid_tab;
use crate::ui::toy_bomb_detail_view::render_toy_bomb_overview;
use crate::ui::{DetailTab, DriverAppView, Route, WorkspaceSection};

pub fn render_box_detail(
    view: &mut DriverAppView,
    box_id: u8,
    tab: DetailTab,
    snap: &StateSnapshot,
    pal: &Palette,
    viewport_width: gpui::Pixels,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let dev_opt = snap.devices.iter().find(|d| d.box_id == box_id).cloned();
    let cfg = view.runtime.config_snapshot();
    let custom_name = dev_opt
        .as_ref()
        .and_then(|d| d.name.clone())
        .or_else(|| cfg.box_names.get(&box_id).cloned());
    let dev_kind = dev_opt
        .as_ref()
        .map(|d| d.kind)
        .unwrap_or(DeviceKind::ButtonBox);
    let kind_id_label = match (dev_kind, l.lang()) {
        (DeviceKind::ToyBomb, Language::En) => format!("ToyBomb {box_id}"),
        (DeviceKind::ToyBomb, Language::Ru) => format!("Бомба {box_id}"),
        (DeviceKind::QuestBox, Language::En) => format!("QuestBox {box_id}"),
        (DeviceKind::QuestBox, Language::Ru) => format!("Квест-бокс {box_id}"),
        (_, Language::En) => format!("Box {box_id}"),
        (_, Language::Ru) => format!("Кнопка {box_id}"),
    };
    let header_title = custom_name.clone().unwrap_or_else(|| kind_id_label.clone());

    let header = div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .items_center()
        .justify_between()
        .px_6()
        .py_3p5()
        .bg(pal.header)
        .border_b_1()
        .border_color(pal.border)
        .child(
            div()
                .min_w(px(0.0))
                .flex()
                .items_center()
                .gap_3()
                .child(hairline_button_icon(
                    "back-devices",
                    UiIcon::ArrowLeft,
                    l.tr("Devices", "Устройства"),
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.route = Route::DevicesHome;
                        cx.notify();
                    }),
                ))
                .child(
                    div()
                        .text_base()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child(header_title),
                )
                .when(custom_name.is_some(), |el| {
                    el.child(
                        div()
                            .text_xs()
                            .text_color(pal.text_muted)
                            .child(kind_id_label.clone()),
                    )
                }),
        )
        .child(
            div()
                .flex_none()
                .flex()
                .items_center()
                .gap_1p5()
                .when_some(dev_opt.as_ref(), |el, dev| {
                    let fw = match dev.source {
                        DeviceSource::PhoneLan => l
                            .tr("Smartphone (Wi-Fi)", "Смартфон (Wi-Fi)")
                            .to_string(),
                        DeviceSource::PhoneHub => l
                            .tr("Smartphone (Receiver AP)", "Смартфон (AP приемника)")
                            .to_string(),
                        DeviceSource::Virtual => match dev.kind {
                            DeviceKind::ToyBomb => {
                                l.tr("Virtual ToyBomb", "Виртуальная бомба").to_string()
                            }
                            DeviceKind::QuestBox => {
                                l.tr("Virtual QuestBox", "Виртуальный квест-бокс").to_string()
                            }
                            _ => l.tr("Virtual Box", "Виртуальная кнопка").to_string(),
                        },
                        DeviceSource::Physical => dev
                            .fw_version
                            .as_deref()
                            .map(|v| match l.lang() {
                                Language::En => format!("Firmware v{v}"),
                                Language::Ru => format!("Прошивка v{v}"),
                            })
                            .unwrap_or_else(|| {
                                l.tr("Legacy firmware", "Устаревшая прошивка").to_string()
                            }),
                    };
                    let (dot, st) = match dev.kind {
                        DeviceKind::ToyBomb => {
                            if !dev.online {
                                (pal.dot_amber, l.tr("Connection Lost", "Связь потеряна"))
                            } else {
                                let st = dev
                                    .bomb
                                    .as_ref()
                                    .map(|b| b.state)
                                    .unwrap_or(quest_driver_protocol::BombGameState::Start);
                                bomb_state_meta(st, pal, l.lang())
                            }
                        }
                        DeviceKind::QuestBox => quest_box_state_meta(dev, pal, l),
                        _ => {
                            if !dev.online {
                                (pal.dot_amber, l.tr("Connection Lost", "Связь потеряна"))
                            } else if dev.locked {
                                (pal.dot_red, l.tr("Locked", "Заблокирована"))
                            } else if dev.status == BoxStatus::Pressed {
                                (pal.dot_blue, l.tr("Pressed", "Нажата"))
                            } else {
                                (pal.dot_green, l.tr("Ready", "Готова"))
                            }
                        }
                    };
                    el.child(div().text_xs().text_color(pal.text_secondary).child(fw))
                        .child(status_pill(dot, st, pal))
                        .child(toolbar_divider(pal))
                })
                .child(theme_toggle_button(
                    "detail-theme-toggle",
                    pal.is_dark,
                    pal,
                    cx.listener({
                        let is_dark = pal.is_dark;
                        move |v, _, _, cx| v.toggle_theme(is_dark, cx)
                    }),
                ))
                .child(locale_toggle_button(
                    "detail-lang-toggle",
                    l.lang(),
                    pal,
                    cx.listener(|v, _, _, cx| {
                        v.toggle_language(cx);
                    }),
                )),
        );

    let sidebar = div()
        .w(px(164.0))
        .flex_none()
        .h_full()
        .p_3()
        .bg(pal.sidebar)
        .border_r_1()
        .border_color(pal.border)
        .flex()
        .flex_col()
        .gap_1()
        .child(sidebar_nav_item_icon(
            "detail-tab-overview",
            UiIcon::Lighting,
            l.tr("Overview", "Обзор"),
            tab == DetailTab::Overview,
            pal,
            cx.listener(move |v, _, _, cx| {
                v.route = Route::BoxDetail {
                    box_id,
                    tab: DetailTab::Overview,
                };
                cx.notify();
            }),
        ))
        .when(dev_kind == DeviceKind::QuestBox, |el| {
            el.child(sidebar_nav_item_icon(
                "detail-tab-rfid",
                UiIcon::Wifi,
                l.tr("RFID Cards", "RFID-карты"),
                tab == DetailTab::Rfid,
                pal,
                cx.listener(move |v, _, _, cx| {
                    v.route = Route::BoxDetail {
                        box_id,
                        tab: DetailTab::Rfid,
                    };
                    cx.notify();
                }),
            ))
        })
        .child(sidebar_nav_item_icon(
            "detail-tab-device",
            UiIcon::Settings,
            l.tr("Device", "Устройство"),
            tab == DetailTab::Device,
            pal,
            cx.listener(move |v, _, _, cx| {
                v.route = Route::BoxDetail {
                    box_id,
                    tab: DetailTab::Device,
                };
                cx.notify();
            }),
        ));

    let body: AnyElement = match dev_opt {
        None => div()
            .flex_1()
            .p_8()
            .child(section_card(
                l.tr("Device not available", "Устройство недоступно"),
                Some(
                    l.tr(
                        "This button box is no longer active in the current session.",
                        "Эта кнопка больше не активна в текущей сессии.",
                    )
                    .into(),
                ),
                pal,
                hairline_button_icon(
                    "missing-back",
                    UiIcon::ArrowLeft,
                    l.tr("Return to Devices", "Вернуться к устройствам"),
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.route = Route::DevicesHome;
                        cx.notify();
                    }),
                ),
            ))
            .into_any_element(),
        Some(dev) => match tab {
            DetailTab::Overview => match dev.kind {
                DeviceKind::ToyBomb => {
                    render_toy_bomb_overview(view, &dev, snap.test_mode, pal, l, cx)
                }
                DeviceKind::QuestBox => render_quest_box_overview(view, &dev, pal, l, cx),
                _ => {
                    let compact_stage = viewport_width < px(1060.0);
                    render_overview_tab(view, &dev, snap, pal, l, compact_stage, cx)
                }
            },
            DetailTab::Rfid => {
                if dev.kind == DeviceKind::QuestBox {
                    render_quest_box_rfid_tab(view, &dev, snap.test_mode, pal, l, cx)
                } else {
                    render_device_tab(view, &dev, snap.test_mode, pal, l, cx)
                }
            }
            DetailTab::Device => render_device_tab(view, &dev, snap.test_mode, pal, l, cx),
        },
    };

    div()
        .flex()
        .flex_col()
        .size_full()
        .bg(pal.canvas)
        .child(header)
        .child(
            div()
                .flex_1()
                .w_full()
                .min_w(px(0.0))
                .min_h(px(0.0))
                .overflow_hidden()
                .flex()
                .child(sidebar)
                .child(body),
        )
        .into_any_element()
}

fn callout_box(
    title: &str,
    value: impl Into<gpui::SharedString>,
    pal: &Palette,
    compact: bool,
    action: Option<AnyElement>,
) -> AnyElement {
    let base = div()
        .p_3()
        .rounded_xl()
        .bg(pal.card)
        .border_1()
        .border_color(pal.border)
        .flex()
        .flex_col()
        .gap_1p5()
        .child(div().text_xs().text_color(pal.text_muted).child(title.to_string()))
        .child(
            div()
                .text_xs()
                .font_weight(gpui::FontWeight::SEMIBOLD)
                .text_color(pal.text_primary)
                .child(value.into()),
        )
        .when_some(action, |el, act| el.child(act));

    if compact {
        base.flex_1().min_w(px(0.0)).into_any_element()
    } else {
        base.w(px(184.0)).flex_none().into_any_element()
    }
}

fn render_overview_tab(
    view: &mut DriverAppView,
    dev: &DeviceState,
    snap: &StateSnapshot,
    pal: &Palette,
    l: L10n,
    compact_stage: bool,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let locked = dev.locked;
    let is_probing = snap.probing_box_id == Some(box_id);
    let can_emulate = dev.online || snap.test_mode;
    let rt_down = Arc::clone(&view.runtime);
    let rt_up = Arc::clone(&view.runtime);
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

    let led_callout = callout_box(
        l.tr("LED Ring", "LED-кольцо"),
        if dev.online {
            format!("RGB({}, {}, {})", dev.color.r, dev.color.g, dev.color.b)
        } else {
            l.tr("Offline", "Офлайн").to_string()
        },
        pal,
        compact_stage,
        None,
    );

    let lock_callout = callout_box(
        l.tr("Lock State", "Блокировка"),
        if dev.locked {
            l.tr("Locked", "Заблокирована")
        } else {
            l.tr("Unlocked", "Разблокирована")
        },
        pal,
        compact_stage,
        Some(hairline_button_icon(
            "detail-toggle-lock",
            if dev.locked {
                UiIcon::Unlock
            } else {
                UiIcon::Lock
            },
            if dev.locked {
                l.tr("Unlock", "Разблокировать")
            } else {
                l.tr("Lock", "Заблокировать")
            },
            pal,
            false,
            false,
            cx.listener(move |v, _, _, _| {
                let cmd = if locked {
                    ClientCommand::Unlock { box_id }
                } else {
                    ClientCommand::Lock { box_id }
                };
                v.runtime.send_operator_command(cmd);
            }),
        )),
    );

    let switch_callout = callout_box(
        l.tr("Arcade Switch", "Нажатие"),
        if dev.status == BoxStatus::Pressed {
            l.tr("Pressed", "Нажата")
        } else {
            l.tr("Released", "Отпущена")
        },
        pal,
        compact_stage,
        if can_emulate {
            Some(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_1()
                    .child(hairline_button(
                        "emu-press",
                        l.tr("Press", "Нажать"),
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, _| {
                            v.runtime.send_operator_command(ClientCommand::EmulateEvent {
                                box_id,
                                event: EmulateEventKind::Pressed,
                            });
                        }),
                    ))
                    .child(hairline_button(
                        "emu-release",
                        l.tr("Release", "Отпустить"),
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, _| {
                            v.runtime.send_operator_command(ClientCommand::EmulateEvent {
                                box_id,
                                event: EmulateEventKind::Released,
                            });
                        }),
                    ))
                    .child(hairline_button(
                        "emu-long",
                        l.tr("Long", "Долгое"),
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, _| {
                            v.runtime.trigger_virtual_long_press(box_id);
                        }),
                    ))
                    .into_any_element(),
            )
        } else {
            None
        },
    );

    let identify_callout = callout_box(
        l.tr("Identify", "Поиск кнопки"),
        if is_probing {
            l.tr("Spotlight Active", "Подсвечивается")
        } else {
            l.tr("Normal", "Обычный")
        },
        pal,
        compact_stage,
        Some(hairline_button_icon(
            "detail-identify",
            UiIcon::Identify,
            if is_probing {
                l.tr("Stop Identify", "Остановить")
            } else {
                l.tr("Identify Box", "Найти кнопку")
            },
            pal,
            is_probing,
            false,
            cx.listener(move |v, _, _, _| {
                let cmd = if is_probing {
                    ClientCommand::Unprobe
                } else {
                    ClientCommand::Probe { box_id }
                };
                v.runtime.send_operator_command(cmd);
            }),
        )),
    );

    let ring_size = if compact_stage { 172.0 } else { 192.0 };
    let ring_el = led_ring_widget(
        format!("detail-ring-{box_id}"),
        ring_size,
        ring_color,
        ring_anim,
        ring_brightness,
        dev.anim_param,
        dev.locked,
        dev.status == BoxStatus::Pressed,
        view.tick,
        can_emulate,
        dome_handlers,
        pal,
    );

    let stage_main: AnyElement = if compact_stage {
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .flex_col()
            .items_center()
            .gap_3()
            .child(
                div()
                    .w_full()
                    .max_w(px(440.0))
                    .flex()
                    .gap_3()
                    .child(led_callout)
                    .child(switch_callout),
            )
            .child(ring_el)
            .child(
                div()
                    .w_full()
                    .max_w(px(440.0))
                    .flex()
                    .gap_3()
                    .child(lock_callout)
                    .child(identify_callout),
            )
            .into_any_element()
    } else {
        let left_callouts = div()
            .flex()
            .flex_col()
            .gap_4()
            .child(led_callout)
            .child(lock_callout);
        let right_callouts = div()
            .flex()
            .flex_col()
            .gap_4()
            .child(switch_callout)
            .child(identify_callout);

        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .items_center()
            .justify_center()
            .gap_4()
            .child(left_callouts)
            .child(ring_el)
            .child(right_callouts)
            .into_any_element()
    };

    let diagram_stage = div()
        .id("box-overview-stage")
        .flex_1()
        .min_w(px(0.0))
        .h_full()
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_4()
        .flex()
        .flex_col()
        .justify_center()
        .items_center()
        .gap_3()
        .child(stage_main)
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .text_center()
                .text_xs()
                .text_color(pal.text_muted)
                .child(if !dev.online {
                    l.tr(
                        "Connection lost — turn on or press this button box to reconnect.",
                        "Связь потеряна — включите или нажмите кнопку для переподключения.",
                    )
                    .to_string()
                } else {
                    match l.lang() {
                        Language::En => format!(
                            "Current animation is controlled globally ({}).",
                            human_animation_name_l10n(dev.animation, l)
                        ),
                        Language::Ru => format!(
                            "Анимация управляется глобально ({}).",
                            human_animation_name_l10n(dev.animation, l)
                        ),
                    }
                }),
        );

    // Flush right-hand inspector: per-box Standby Color ONLY (no per-box animation controls)
    let cur_color = dev.color;
    let cur_anim = dev.animation;
    let rt_r = Arc::clone(&view.runtime);
    let rt_g = Arc::clone(&view.runtime);
    let rt_b = Arc::clone(&view.runtime);

    let inspector = div()
        .id("box-overview-inspector")
        .w(px(264.0))
        .flex_none()
        .min_w(px(0.0))
        .h_full()
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_4()
        .bg(pal.sidebar)
        .border_l_1()
        .border_color(pal.border)
        .flex()
        .flex_col()
        .gap_4()
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .w_full()
                        .min_w(px(0.0))
                        .text_sm()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child(l.tr("Standby Color", "Цвет ожидания")),
                )
                .child(
                    div()
                        .w_full()
                        .min_w(px(0.0))
                        .text_xs()
                        .text_color(pal.text_secondary)
                        .child(l.tr(
                            "Choose the default standby color saved for this button box. Animation stays shared across all boxes.",
                            "Выберите цвет по умолчанию для этой кнопки. Анимация остаётся общей для всех кнопок.",
                        )),
                ),
        )
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .flex_wrap()
                .gap_2()
                .children(standby_color_presets().into_iter().map(|(name, preset)| {
                    let selected = cur_color == preset;
                    div()
                        .id(SharedString::from(format!("preset-{name}")))
                        .w(px(30.0))
                        .h(px(30.0))
                        .rounded_lg()
                        .bg(rgb_u8(preset.r, preset.g, preset.b, 1.0))
                        .border_2()
                        .border_color(if selected { pal.text_primary } else { pal.border })
                        .cursor_pointer()
                        .on_click(cx.listener(move |v, _, _, _| {
                            v.runtime.send_operator_command(ClientCommand::ConfigBox {
                                box_id,
                                color: preset,
                                animation: cur_anim,
                                locked: None,
                            });
                        }))
                })),
        )
        .child(value_bar_control(
            "rgb-red",
            l.tr("Red", "Красный"),
            cur_color.r,
            0,
            255,
            cur_color.r.to_string(),
            pal,
            Rc::new(move |val, _, _| {
                rt_r.send_operator_command(ClientCommand::ConfigBox {
                    box_id,
                    color: RgbColor::new(val, cur_color.g, cur_color.b),
                    animation: cur_anim,
                    locked: None,
                });
            }),
        ))
        .child(value_bar_control(
            "rgb-green",
            l.tr("Green", "Зелёный"),
            cur_color.g,
            0,
            255,
            cur_color.g.to_string(),
            pal,
            Rc::new(move |val, _, _| {
                rt_g.send_operator_command(ClientCommand::ConfigBox {
                    box_id,
                    color: RgbColor::new(cur_color.r, val, cur_color.b),
                    animation: cur_anim,
                    locked: None,
                });
            }),
        ))
        .child(value_bar_control(
            "rgb-blue",
            l.tr("Blue", "Синий"),
            cur_color.b,
            0,
            255,
            cur_color.b.to_string(),
            pal,
            Rc::new(move |val, _, _| {
                rt_b.send_operator_command(ClientCommand::ConfigBox {
                    box_id,
                    color: RgbColor::new(cur_color.r, cur_color.g, val),
                    animation: cur_anim,
                    locked: None,
                });
            }),
        ));

    div()
        .flex_1()
        .min_w(px(0.0))
        .min_h(px(0.0))
        .overflow_hidden()
        .flex()
        .h_full()
        .child(diagram_stage)
        .child(inspector)
        .into_any_element()
}

fn render_device_tab(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let has_custom_name = dev.name.is_some();
    let is_button_box = dev.kind == DeviceKind::ButtonBox;
    let is_phone = matches!(dev.source, DeviceSource::PhoneLan | DeviceSource::PhoneHub);
    let source = dev.source;
    let source_str = match dev.source {
        DeviceSource::Physical => match dev.kind {
            DeviceKind::ToyBomb => l.tr("Physical ToyBomb", "Физическая бомба"),
            DeviceKind::QuestBox => l.tr("Physical QuestBox", "Физический квест-бокс"),
            _ => l.tr("Physical Button Box", "Физическая кнопка"),
        },
        DeviceSource::Virtual => l.tr("Virtual (Test Mode)", "Виртуальное (тестовый режим)"),
        DeviceSource::PhoneLan => l.tr("Smartphone (Wi-Fi)", "Смартфон (Wi-Fi)"),
        DeviceSource::PhoneHub => l.tr("Smartphone (Receiver AP)", "Смартфон (AP приемника)"),
    };
    let kind_label = dev.kind.display_label();
    let caps_str = format!("0x{:04X}", dev.capabilities);
    let id_str = match (dev.kind, l.lang()) {
        (DeviceKind::ToyBomb, Language::En) => format!("ToyBomb {box_id}"),
        (DeviceKind::ToyBomb, Language::Ru) => format!("Бомба {box_id}"),
        (DeviceKind::QuestBox, Language::En) => format!("QuestBox {box_id}"),
        (DeviceKind::QuestBox, Language::Ru) => format!("Квест-бокс {box_id}"),
        (_, Language::En) => format!("Box {box_id}"),
        (_, Language::Ru) => format!("Кнопка {box_id}"),
    };
    let fw_str = if is_phone {
        l.tr("Web Remote", "Веб-пульт").to_string()
    } else {
        dev.fw_version
            .as_deref()
            .map(|v| format!("v{v}"))
            .unwrap_or_else(|| l.tr("Legacy (v1)", "Устаревшая (v1)").to_string())
    };

    let rename_card = section_card(
        l.tr("Device Name", "Имя устройства"),
        Some(
            l.tr(
                "Shown in Devices, Firmware Updates, and shared with connected games (up to 32 characters).",
                "Отображается в списке устройств, обновлениях и передаётся в подключённые игры (до 32 символов).",
            )
            .into(),
        ),
        pal,
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .items_center()
            .gap_2()
            .child(view.rename_input.clone())
            .child(primary_button_icon(
                "detail-rename-save",
                UiIcon::Check,
                l.tr("Save", "Сохранить"),
                pal,
                false,
                cx.listener(move |v, _, _, cx| {
                    let raw = v.rename_input.read(cx).text();
                    v.submit_box_rename(box_id, raw, cx);
                }),
            ))
            .child(hairline_button_icon(
                "detail-rename-reset",
                UiIcon::Restore,
                l.tr("Reset", "Сбросить"),
                pal,
                false,
                !has_custom_name,
                cx.listener(move |v, _, _, cx| {
                    v.submit_box_rename(box_id, String::new(), cx);
                }),
            )),
    );

    let details_card = section_card(
        l.tr("Device details", "Сведения об устройстве"),
        None,
        pal,
        div()
            .flex()
            .flex_col()
            .child(kv_row(l.tr("Device Type", "Тип устройства"), kind_label, pal))
            .child(kv_row(l.tr("Hardware ID", "ID устройства"), id_str, pal))
            .child(kv_row(l.tr("Source", "Источник"), source_str, pal))
            .when(!is_phone, |el| {
                el.child(kv_row(l.tr("Firmware", "Прошивка"), fw_str, pal))
                    .child(kv_row(l.tr("Capabilities", "Возможности"), caps_str, pal))
            })
            .child(kv_row(
                l.tr("Status", "Статус"),
                match dev.kind {
                    DeviceKind::ToyBomb => {
                        if !dev.online {
                            l.tr("Connection Lost", "Связь потеряна")
                        } else {
                            let st = dev
                                .bomb
                                .as_ref()
                                .map(|b| b.state)
                                .unwrap_or(quest_driver_protocol::BombGameState::Start);
                            bomb_state_meta(st, pal, l.lang()).1
                        }
                    }
                    DeviceKind::QuestBox => quest_box_state_meta(dev, pal, l).1,
                    _ => {
                        if !dev.online {
                            l.tr("Connection Lost", "Связь потеряна")
                        } else if dev.locked {
                            l.tr("Locked", "Заблокирована")
                        } else {
                            l.tr("Ready", "Готова")
                        }
                    }
                },
                pal,
            ))
            .when(is_button_box, |el| {
                el.child(kv_row(
                    l.tr("Brightness", "Яркость"),
                    format!("{} / 255", dev.brightness),
                    pal,
                ))
            })
            .child(kv_row(
                l.tr("Last Seen", "Последний сигнал"),
                match l.lang() {
                    Language::En => format!("{} ms", dev.last_seen_ms),
                    Language::Ru => format!("{} мс", dev.last_seen_ms),
                },
                pal,
            )),
    );

    let actions_card = section_card(
        l.tr("Maintenance", "Обслуживание"),
        None,
        pal,
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .flex_wrap()
            .items_center()
            .justify_between()
            .gap_2()
            .when(!is_phone, |el| {
                el.child(primary_button_icon(
                    "detail-update-fw",
                    UiIcon::Download,
                    l.tr("Update Firmware", "Обновить прошивку"),
                    pal,
                    test_mode || !dev.online,
                    cx.listener(move |v, _, _, cx| {
                        v.ota_selected_boxes.insert(box_id);
                        v.open_workspace(WorkspaceSection::Firmware, cx);
                    }),
                ))
            })
            .when(!is_button_box && !is_phone, |el| {
                el.child(hairline_button_icon(
                    "detail-dev-identify",
                    UiIcon::Identify,
                    l.tr("Identify Device", "Найти устройство"),
                    pal,
                    false,
                    !dev.online,
                    cx.listener(move |v, _, _, _| {
                        v.runtime
                            .send_operator_command(ClientCommand::IdentifyDevice { box_id });
                    }),
                ))
            })
            .child(hairline_button_icon(
                "detail-forget",
                if is_phone {
                    UiIcon::Unplug
                } else {
                    UiIcon::Trash
                },
                if is_phone {
                    l.tr("Disconnect Phone", "Отключить смартфон")
                } else {
                    l.tr("Forget Device", "Забыть устройство")
                },
                pal,
                false,
                false,
                cx.listener(move |v, _, _, cx| {
                    if source == DeviceSource::PhoneLan {
                        v.runtime.kick_phone(box_id);
                    } else {
                        if !is_button_box {
                            v.runtime
                                .send_operator_command(ClientCommand::UnpairDevice { box_id });
                        }
                        v.runtime
                            .send_operator_command(ClientCommand::Unregister { box_id });
                        v.runtime.rename_box(box_id, None);
                    }
                    v.route = Route::DevicesHome;
                    cx.notify();
                }),
            )),
    );

    div()
        .id("box-device-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(rename_card)
        .child(details_card)
        .child(actions_card)
        .into_any_element()
}
