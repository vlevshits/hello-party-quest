use std::rc::Rc;
use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceSource, DeviceState, EmulateEventKind, RgbColor,
    StateSnapshot,
};

use crate::theme::Palette;
use crate::ui::components::{
    DomePressHandlers, hairline_button, human_animation_name, kv_row, led_ring_widget,
    primary_button, rgb_u8, section_card, sidebar_nav_item, standby_color_presets, status_pill,
    value_bar_control,
};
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
    let dev_opt = snap.devices.iter().find(|d| d.box_id == box_id).cloned();
    let cfg = view.runtime.config_snapshot();
    let custom_name = dev_opt
        .as_ref()
        .and_then(|d| d.name.clone())
        .or_else(|| cfg.box_names.get(&box_id).cloned());
    let header_title = custom_name
        .clone()
        .unwrap_or_else(|| format!("Box {box_id}"));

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
                .child(hairline_button(
                    "back-devices",
                    "< Devices",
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
                            .child(format!("Box {box_id}")),
                    )
                }),
        )
        .when_some(dev_opt.as_ref(), |el, dev| {
            let fw = match dev.source {
                DeviceSource::PhoneLan => "Smartphone (Wi-Fi)".to_string(),
                DeviceSource::PhoneHub => "Smartphone (Receiver AP)".to_string(),
                DeviceSource::Virtual => "Virtual Box".to_string(),
                DeviceSource::Physical => dev
                    .fw_version
                    .as_deref()
                    .map(|v| format!("Firmware v{v}"))
                    .unwrap_or_else(|| "Legacy firmware".to_string()),
            };
            let (dot, st) = if !dev.online {
                (pal.dot_amber, "Connection Lost")
            } else if dev.locked {
                (pal.dot_red, "Locked")
            } else if dev.status == BoxStatus::Pressed {
                (pal.dot_blue, "Pressed")
            } else {
                (pal.dot_green, "Ready")
            };
            el.child(
                div()
                    .flex_none()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(div().text_xs().text_color(pal.text_secondary).child(fw))
                    .child(status_pill(dot, st, pal)),
            )
        });

    let sidebar = div()
        .w(px(156.0))
        .flex_none()
        .h_full()
        .p_3()
        .bg(pal.sidebar)
        .border_r_1()
        .border_color(pal.border)
        .flex()
        .flex_col()
        .gap_1()
        .child(sidebar_nav_item(
            "detail-tab-overview",
            "Overview",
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
        .child(sidebar_nav_item(
            "detail-tab-device",
            "Device",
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
                "Device not available",
                Some("This button box is no longer active in the current session.".into()),
                pal,
                hairline_button(
                    "missing-back",
                    "Return to Devices",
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
            DetailTab::Overview => {
                let compact_stage = viewport_width < px(1020.0);
                render_overview_tab(view, &dev, snap, pal, compact_stage, cx)
            }
            DetailTab::Device => render_device_tab(view, &dev, snap.test_mode, pal, cx),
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
        base.w(px(152.0)).flex_none().into_any_element()
    }
}

fn render_overview_tab(
    view: &mut DriverAppView,
    dev: &DeviceState,
    snap: &StateSnapshot,
    pal: &Palette,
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
    } else {
        RgbColor::new(55, 62, 74)
    };
    let ring_anim = if dev.online {
        dev.animation
    } else {
        AnimationMode::Still
    };
    let ring_brightness = if dev.online { dev.brightness } else { 45 };

    let led_callout = callout_box(
        "LED Ring",
        if dev.online {
            format!("RGB({}, {}, {})", dev.color.r, dev.color.g, dev.color.b)
        } else {
            "Offline".to_string()
        },
        pal,
        compact_stage,
        None,
    );

    let lock_callout = callout_box(
        "Lock State",
        if dev.locked { "Locked" } else { "Unlocked" },
        pal,
        compact_stage,
        Some(hairline_button(
            "detail-toggle-lock",
            if dev.locked { "Unlock" } else { "Lock" },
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
        "Arcade Switch",
        if dev.status == BoxStatus::Pressed {
            "Pressed"
        } else {
            "Released"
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
                        "Press",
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
                        "Release",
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
                        "Long",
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
        "Identify",
        if is_probing {
            "Spotlight Active"
        } else {
            "Normal"
        },
        pal,
        compact_stage,
        Some(hairline_button(
            "detail-identify",
            if is_probing { "Stop Identify" } else { "Identify Box" },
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
                    .max_w(px(380.0))
                    .flex()
                    .gap_3()
                    .child(led_callout)
                    .child(switch_callout),
            )
            .child(ring_el)
            .child(
                div()
                    .w_full()
                    .max_w(px(380.0))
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
                    "Connection lost — turn on or press this button box to reconnect.".to_string()
                } else {
                    format!(
                        "Current animation is controlled globally ({}).",
                        human_animation_name(dev.animation)
                    )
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
                        .child("Standby Color"),
                )
                .child(
                    div()
                        .w_full()
                        .min_w(px(0.0))
                        .text_xs()
                        .text_color(pal.text_secondary)
                        .child("Choose the default standby color saved for this button box. Animation stays shared across all boxes."),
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
            "Red",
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
            "Green",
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
            "Blue",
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
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let has_custom_name = dev.name.is_some();
    let is_phone = matches!(dev.source, DeviceSource::PhoneLan | DeviceSource::PhoneHub);
    let source = dev.source;
    let source_str = match dev.source {
        DeviceSource::Physical => "Physical Button Box",
        DeviceSource::Virtual => "Virtual (Test Mode)",
        DeviceSource::PhoneLan => "Smartphone (Wi-Fi)",
        DeviceSource::PhoneHub => "Smartphone (Receiver AP)",
    };
    let fw_str = if is_phone {
        "Web Remote".to_string()
    } else {
        dev.fw_version
            .as_deref()
            .map(|v| format!("v{v}"))
            .unwrap_or_else(|| "Legacy (v1)".to_string())
    };

    let rename_card = section_card(
        "Button Name",
        Some("Shown in Devices, Firmware Updates, and shared with connected games (up to 32 characters).".into()),
        pal,
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .items_center()
            .gap_2()
            .child(view.rename_input.clone())
            .child(primary_button(
                "detail-rename-save",
                "Save",
                pal,
                false,
                cx.listener(move |v, _, _, cx| {
                    let raw = v.rename_input.read(cx).text();
                    v.submit_box_rename(box_id, raw, cx);
                }),
            ))
            .child(hairline_button(
                "detail-rename-reset",
                "Reset",
                pal,
                false,
                !has_custom_name,
                cx.listener(move |v, _, _, cx| {
                    v.submit_box_rename(box_id, String::new(), cx);
                }),
            )),
    );

    let details_card = section_card(
        "Device details",
        None,
        pal,
        div()
            .flex()
            .flex_col()
            .child(kv_row("Hardware ID", format!("Box {box_id}"), pal))
            .child(kv_row("Source", source_str, pal))
            .when(!is_phone, |el| el.child(kv_row("Firmware", fw_str, pal)))
            .child(kv_row(
                "Status",
                if !dev.online {
                    "Connection Lost"
                } else if dev.locked {
                    "Locked"
                } else {
                    "Ready"
                },
                pal,
            ))
            .child(kv_row("Brightness", format!("{} / 255", dev.brightness), pal))
            .child(kv_row("Last Seen", format!("{} ms", dev.last_seen_ms), pal)),
    );

    let actions_card = section_card(
        "Maintenance",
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
                el.child(primary_button(
                    "detail-update-fw",
                    "Update Firmware",
                    pal,
                    test_mode || !dev.online,
                    cx.listener(move |v, _, _, cx| {
                        v.ota_selected_boxes.insert(box_id);
                        v.open_workspace(WorkspaceSection::Connection, cx);
                    }),
                ))
            })
            .child(hairline_button(
                "detail-forget",
                if is_phone { "Disconnect Phone" } else { "Forget Device" },
                pal,
                false,
                false,
                cx.listener(move |v, _, _, cx| {
                    if source == DeviceSource::PhoneLan {
                        v.runtime.kick_phone(box_id);
                    } else {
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
