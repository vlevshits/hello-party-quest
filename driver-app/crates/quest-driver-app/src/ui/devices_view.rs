use std::rc::Rc;
use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, Window, div, prelude::*, px};
use quest_driver_core::ota::{any_update_available, box_has_available_update, ButtonBoxRelease};
use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceSource, DeviceState, RgbColor, StateSnapshot,
    TransportState,
};

use crate::actions::OpenMiniWidget;
use crate::theme::Palette;
use crate::ui::components::{
    CardIconKind, DomePressHandlers, hairline_button, icon_action_button, led_ring_widget,
    primary_button, rgb_u8, status_pill,
};
use crate::ui::{DetailTab, DriverAppView, WorkspaceSection};

fn box_status_meta(dev: &DeviceState, pal: &Palette) -> (gpui::Rgba, &'static str) {
    if !dev.online {
        return (pal.dot_amber, "Connection Lost");
    }
    match dev.status {
        BoxStatus::Pressed => (pal.dot_blue, "Pressed"),
        BoxStatus::Locked => (pal.dot_red, "Locked"),
        BoxStatus::Unregistered => (pal.dot_neutral, "Unregistered"),
        BoxStatus::Idle => (pal.dot_green, "Ready"),
    }
}

pub fn render_devices_home(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let ota = view
        .runtime
        .ota_state
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();

    let dev_count = snap.devices.len();
    let offline_count = snap.devices.iter().filter(|d| !d.online).count();
    let subtitle = match snap.transport.state {
        TransportState::Connected => {
            let noun = if dev_count == 1 { "device" } else { "devices" };
            let hub_name = snap
                .transport
                .display_name
                .as_deref()
                .unwrap_or("Receiver Hub");
            if offline_count > 0 {
                format!("{dev_count} {noun} ({offline_count} offline) · {hub_name}")
            } else {
                format!("{dev_count} {noun} · {hub_name}")
            }
        }
        TransportState::TestMode => format!("{dev_count} virtual devices · Test Mode"),
        TransportState::Reconnecting => format!(
            "Reconnecting to Receiver Hub (attempt #{})",
            snap.transport.reconnect_attempt
        ),
        TransportState::Connecting => "Connecting to Receiver Hub...".to_string(),
        TransportState::Disconnected => {
            if dev_count > 0 {
                let noun = if dev_count == 1 { "phone button" } else { "phone buttons" };
                format!("{dev_count} {noun} · Wi-Fi Remote")
            } else {
                "No Receiver Hub connected".to_string()
            }
        }
    };

    let primary_cta = if matches!(snap.transport.state, TransportState::Disconnected) && dev_count == 0 {
        primary_button("cta-connect", "Connect Receiver", pal, false, cx.listener(|v, _, _, cx| {
            v.open_workspace(WorkspaceSection::Connection, cx);
        }))
    } else if any_update_available(
        snap,
        ota.latest_release.as_ref(),
        ota.latest_receiver_release.as_ref(),
    ) {
        primary_button("cta-updates", "Review Updates", pal, false, cx.listener(|v, _, _, cx| {
            v.open_workspace(WorkspaceSection::Connection, cx);
        }))
    } else {
        let probing = snap.probing_box_id.is_some();
        primary_button(
            "cta-restore",
            if probing { "End Identify" } else { "Restore Standby" },
            pal,
            false,
            cx.listener(move |v, _, _, cx| {
                let engine = Arc::clone(&v.runtime.engine);
                v.runtime.tokio_rt.spawn(async move {
                    if probing {
                        let _ = engine.execute_operator_command(ClientCommand::Unprobe).await;
                    } else {
                        let _ = engine.restore_standby().await;
                    }
                });
                cx.notify();
            }),
        )
    };

    let settings_target = if matches!(snap.transport.state, TransportState::Disconnected) {
        WorkspaceSection::Connection
    } else {
        WorkspaceSection::Lighting
    };
    let test_mode_active = snap.test_mode;
    let ota_busy = ota.running || ota.receiver_running;

    let header = div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .items_center()
        .justify_between()
        .gap_3()
        .px_6()
        .py_4()
        .bg(pal.header)
        .border_b_1()
        .border_color(pal.border)
        .child(
            div()
                .flex_1()
                .min_w(px(0.0))
                .flex()
                .flex_col()
                .gap_0p5()
                .child(
                    div()
                        .text_lg()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child("Devices"),
                )
                .child(div().text_xs().text_color(pal.text_secondary).child(subtitle)),
        )
        .child(
            div()
                .flex_none()
                .flex()
                .items_center()
                .gap_2()
                .child(hairline_button(
                    "nav-test-mode",
                    "Test Mode",
                    pal,
                    test_mode_active,
                    ota_busy,
                    cx.listener(move |v, _, _, cx| {
                        v.runtime.set_test_mode(!test_mode_active, None);
                        cx.notify();
                    }),
                ))
                .child(hairline_button(
                    "nav-phone-qr",
                    "Phone QR",
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.open_workspace(WorkspaceSection::Phones, cx);
                    }),
                ))
                .child(hairline_button(
                    "nav-mini-widget",
                    "Mini Widget",
                    pal,
                    false,
                    false,
                    |_, window, cx| {
                        window.dispatch_action(Box::new(OpenMiniWidget), cx);
                    },
                ))
                .child(hairline_button(
                    "nav-settings",
                    "Settings",
                    pal,
                    false,
                    false,
                    cx.listener(move |v, _, _, cx| v.open_workspace(settings_target, cx)),
                ))
                .child(primary_cta),
        );

    let mut banners = div().flex().flex_col().gap_2();
    let mut has_banner = false;

    if snap.test_mode {
        has_banner = true;
        banners = banners.child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .px_4()
                .py_2p5()
                .rounded_xl()
                .bg(pal.card)
                .border_1()
                .border_color(pal.border)
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(status_pill(pal.dot_amber, "Test Mode", pal))
                        .child(
                            div()
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .child("Press or hold any button dome to simulate a tap or 1s long press."),
                        ),
                )
                .child(hairline_button(
                    "banner-exit-tm",
                    "Exit Test Mode",
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.runtime.set_test_mode(false, None);
                        cx.notify();
                    }),
                )),
        );
    }

    if let Some(ctrl) = &snap.controller {
        has_banner = true;
        let label = format!("Controlled by {}", ctrl.client_name);
        banners = banners.child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .px_4()
                .py_2p5()
                .rounded_xl()
                .bg(pal.card)
                .border_1()
                .border_color(pal.border)
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(status_pill(pal.dot_blue, "Active Controller", pal))
                        .child(div().text_xs().text_color(pal.text_primary).child(label)),
                )
                .child(hairline_button(
                    "banner-release",
                    "Release Control",
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        let engine = Arc::clone(&v.runtime.engine);
                        v.runtime.tokio_rt.spawn(async move {
                            let _ = engine.force_release_control().await;
                        });
                        cx.notify();
                    }),
                )),
        );
    }

    if snap.transport.state == TransportState::Reconnecting {
        has_banner = true;
        let msg = snap
            .transport
            .error
            .clone()
            .unwrap_or_else(|| "Searching for Receiver Hub...".to_string());
        banners = banners.child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .px_4()
                .py_2p5()
                .rounded_xl()
                .bg(pal.card)
                .border_1()
                .border_color(pal.border)
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(status_pill(pal.dot_amber, "Reconnecting", pal))
                        .child(div().text_xs().text_color(pal.text_secondary).child(msg)),
                )
                .child(hairline_button(
                    "banner-disconnect",
                    "Stop Reconnecting",
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.runtime.disconnect_transport();
                        cx.notify();
                    }),
                )),
        );
    }

    let body_content: AnyElement = if snap.devices.is_empty() {
        let is_disc = snap.transport.state == TransportState::Disconnected;
        div()
            .flex()
            .flex_col()
            .items_center()
            .justify_center()
            .gap_3()
            .py(px(64.0))
            .px_6()
            .rounded_xl()
            .bg(pal.card)
            .border_1()
            .border_color(pal.border)
            .child(
                div()
                    .text_sm()
                    .font_weight(gpui::FontWeight::SEMIBOLD)
                    .text_color(pal.text_primary)
                    .child(if is_disc {
                        "Connect a Receiver Hub to manage your button boxes"
                    } else {
                        "Waiting for button boxes to announce"
                    }),
            )
            .child(
                div()
                    .text_xs()
                    .text_color(pal.text_secondary)
                    .child(if is_disc {
                        "Attach a Receiver Hub over USB or Bluetooth, or turn on Virtual Test Mode to develop without hardware."
                    } else {
                        "Press any paired physical arcade button or refresh the device list."
                    }),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .pt_2()
                    .when(is_disc, |el| {
                        el.child(primary_button(
                            "empty-connect",
                            "Connect Receiver",
                            pal,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.open_workspace(WorkspaceSection::Connection, cx);
                            }),
                        ))
                    })
                    .child(hairline_button(
                        "empty-phone-qr",
                        "Use Smartphones (QR)",
                        pal,
                        false,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.open_workspace(WorkspaceSection::Phones, cx);
                        }),
                    ))
                    .child(hairline_button(
                        "empty-test-mode",
                        "Start Virtual Test Mode",
                        pal,
                        false,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.runtime.set_test_mode(true, None);
                            cx.notify();
                        }),
                    )),
            )
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_wrap()
            .gap_4()
            .children(snap.devices.iter().map(|dev| {
                let is_probing = snap.probing_box_id == Some(dev.box_id);
                render_device_card(
                    view,
                    dev,
                    snap.test_mode,
                    is_probing,
                    ota.latest_release.as_ref(),
                    pal,
                    cx,
                )
            }))
            .into_any_element()
    };

    div()
        .flex()
        .flex_col()
        .size_full()
        .bg(pal.canvas)
        .child(header)
        .child(
            div()
                .id("devices-scroll")
                .flex_1()
                .w_full()
                .min_w(px(0.0))
                .overflow_y_scroll()
                .overflow_x_hidden()
                .p_6()
                .flex()
                .flex_col()
                .gap_4()
                .when(has_banner, |el| el.child(banners))
                .child(body_content),
        )
        .into_any_element()
}

fn render_device_card(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    is_probing: bool,
    latest_box: Option<&ButtonBoxRelease>,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let locked = dev.locked;
    let (dot, status_text) = box_status_meta(dev, pal);
    let is_phone = matches!(dev.source, DeviceSource::PhoneLan | DeviceSource::PhoneHub);
    let has_update = !test_mode && !is_phone && box_has_available_update(dev, latest_box);
    let fw_label = match dev.source {
        DeviceSource::PhoneLan => "Phone".to_string(),
        DeviceSource::PhoneHub => "AP Phone".to_string(),
        _ => dev
            .fw_version
            .as_deref()
            .map(|v| format!("v{v}"))
            .unwrap_or_else(|| "Legacy".to_string()),
    };

    let can_emulate = dev.online || test_mode;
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

    let menu_open = view.open_menu_box_id == Some(box_id);
    let hover_bg = pal.card_hover;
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

    div()
        .id(SharedString::from(format!("box-card-{box_id}")))
        .relative()
        .w(px(236.0))
        .p_4()
        .rounded_xl()
        .bg(pal.card)
        .border_1()
        .border_color(if dev.online {
            pal.border
        } else {
            pal.border_subtle
        })
        .hover(move |s| s.bg(hover_bg))
        .cursor_pointer()
        .on_click(cx.listener(move |v, _, _, cx| {
            v.open_menu_box_id = None;
            v.open_box_detail(box_id, DetailTab::Overview, cx);
        }))
        .flex()
        .flex_col()
        .gap_3()
        .child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .child(status_pill(dot, status_text, pal))
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_1p5()
                        .when(has_update, |el| {
                            el.child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(pal.accent))
                        })
                        .child(
                            div()
                                .text_xs()
                                .text_color(pal.text_muted)
                                .child(fw_label),
                        ),
                ),
        )
        .child(
            div().flex().justify_center().py_2().child(led_ring_widget(
                format!("card-ring-{box_id}"),
                120.0,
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
            )),
        )
        .child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .gap_2()
                .child(
                    div()
                        .flex_1()
                        .min_w(px(0.0))
                        .flex()
                        .flex_col()
                        .gap_0p5()
                        .child(
                            div()
                                .w_full()
                                .min_w(px(0.0))
                                .overflow_hidden()
                                .whitespace_nowrap()
                                .text_sm()
                                .font_weight(gpui::FontWeight::SEMIBOLD)
                                .text_color(if dev.online {
                                    pal.text_primary
                                } else {
                                    pal.text_secondary
                                })
                                .child(
                                    dev.name
                                        .clone()
                                        .unwrap_or_else(|| format!("Box {box_id}")),
                                ),
                        )
                        .when(dev.name.is_some() || has_update, |el| {
                            el.child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap_1p5()
                                    .when(dev.name.is_some(), |row| {
                                        row.child(
                                            div()
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.text_muted)
                                                .child(format!("Box {box_id}")),
                                        )
                                    })
                                    .when(has_update, |row| {
                                        row.child(
                                            div()
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.accent)
                                                .child("Update"),
                                        )
                                    }),
                            )
                        }),
                )
                .child(
                    div()
                        .flex_none()
                        .flex()
                        .items_center()
                        .gap_1()
                        .child(icon_action_button(
                            format!("card-identify-{box_id}"),
                            CardIconKind::Identify,
                            is_probing.then_some(pal.accent),
                            pal,
                            cx.listener(move |v, _, _, cx| {
                                cx.stop_propagation();
                                v.open_menu_box_id = None;
                                let cmd = if is_probing {
                                    ClientCommand::Unprobe
                                } else {
                                    ClientCommand::Probe { box_id }
                                };
                                v.runtime.send_operator_command(cmd);
                                cx.notify();
                            }),
                        ))
                        .child(icon_action_button(
                            format!("card-lock-{box_id}"),
                            if locked {
                                CardIconKind::Lock
                            } else {
                                CardIconKind::Unlock
                            },
                            locked.then_some(pal.dot_red),
                            pal,
                            cx.listener(move |v, _, _, cx| {
                                cx.stop_propagation();
                                v.open_menu_box_id = None;
                                let cmd = if locked {
                                    ClientCommand::Unlock { box_id }
                                } else {
                                    ClientCommand::Lock { box_id }
                                };
                                v.runtime.send_operator_command(cmd);
                                cx.notify();
                            }),
                        ))
                        .child(
                            div()
                                .id(SharedString::from(format!("card-menu-btn-{box_id}")))
                                .w(px(26.0))
                                .h(px(26.0))
                                .flex_none()
                                .flex()
                                .items_center()
                                .justify_center()
                                .rounded_md()
                                .bg(pal.surface_inset)
                                .border_1()
                                .border_color(pal.border)
                                .hover(move |s| s.bg(hover_bg))
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .cursor_pointer()
                                .on_click(cx.listener(move |v, _, _, cx| {
                                    cx.stop_propagation();
                                    v.open_menu_box_id = if v.open_menu_box_id == Some(box_id) {
                                        None
                                    } else {
                                        Some(box_id)
                                    };
                                    cx.notify();
                                }))
                                .child("···"),
                        ),
                ),
        )
        .when(menu_open, |el| el.child(render_overflow_menu(dev, test_mode, pal, cx)))
        .into_any_element()
}

type MenuActionFn = Box<dyn Fn(&mut DriverAppView, &mut Window, &mut Context<DriverAppView>) + 'static>;

fn render_overflow_menu(
    dev: &DeviceState,
    test_mode: bool,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let locked = dev.locked;
    let is_phone = matches!(dev.source, DeviceSource::PhoneLan | DeviceSource::PhoneHub);
    let source = dev.source;
    let item_btn = |id: String,
                    label: &'static str,
                    disabled: bool,
                    danger: bool,
                    on_click: MenuActionFn| {
        let hover_bg = pal.card_hover;
        let text_c = if disabled {
            pal.text_muted
        } else if danger {
            rgb_u8(239, 68, 68, 1.0)
        } else {
            pal.text_primary
        };
        let mut el = div()
            .id(SharedString::from(id))
            .px_2p5()
            .py_1p5()
            .rounded_md()
            .text_xs()
            .text_color(text_c)
            .child(label);
        if !disabled {
            el = el
                .cursor_pointer()
                .hover(move |s| s.bg(hover_bg))
                .on_click(cx.listener(move |v, _, w, cx| {
                    cx.stop_propagation();
                    v.open_menu_box_id = None;
                    on_click(v, w, cx);
                    cx.notify();
                }));
        }
        el
    };

    div()
        .mt_1()
        .pt_2()
        .border_t_1()
        .border_color(pal.border_subtle)
        .flex()
        .flex_col()
        .gap_0p5()
        .child(item_btn(
            format!("m-rename-{box_id}"),
            "Rename",
            false,
            false,
            Box::new(move |v, _, cx| {
                v.open_box_detail(box_id, DetailTab::Device, cx);
            }),
        ))
        .child(item_btn(
            format!("m-id-{box_id}"),
            "Identify",
            false,
            false,
            Box::new(move |v, _, _| {
                v.runtime.send_operator_command(ClientCommand::Probe { box_id });
            }),
        ))
        .child(item_btn(
            format!("m-lock-{box_id}"),
            if locked { "Unlock" } else { "Lock" },
            false,
            false,
            Box::new(move |v, _, _| {
                let cmd = if locked {
                    ClientCommand::Unlock { box_id }
                } else {
                    ClientCommand::Lock { box_id }
                };
                v.runtime.send_operator_command(cmd);
            }),
        ))
        .when(!is_phone, |el| {
            el.child(item_btn(
                format!("m-ota-{box_id}"),
                "Update Firmware",
                test_mode,
                false,
                Box::new(move |v, _, cx| {
                    v.ota_selected_boxes.insert(box_id);
                    v.open_workspace(WorkspaceSection::Connection, cx);
                }),
            ))
        })
        .child(item_btn(
            format!("m-forget-{box_id}"),
            if is_phone { "Disconnect Phone" } else { "Forget Device" },
            false,
            true,
            Box::new(move |v, _, _| {
                if source == DeviceSource::PhoneLan {
                    v.runtime.kick_phone(box_id);
                } else {
                    v.runtime
                        .send_operator_command(ClientCommand::Unregister { box_id });
                    v.runtime.rename_box(box_id, None);
                }
            }),
        ))
        .into_any_element()
}
