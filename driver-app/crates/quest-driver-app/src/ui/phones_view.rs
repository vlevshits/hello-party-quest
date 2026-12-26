use gpui::{div, prelude::*, px, AnyElement, Context};
use quest_driver_core::{
    discover_lan_ipv4_addresses, hub_fw_meets_min, HubFwSupport, MIN_HUB_FW_PHONE_AP,
};
use quest_driver_protocol::{BoxStatus, DeviceSource, StateSnapshot, TransportKind, TransportState};

use crate::theme::Palette;
use crate::ui::components::{
    copy_to_clipboard, hairline_button, kv_row, primary_button, section_card, status_pill,
    toggle_switch,
};
use crate::ui::qr::{escape_wifi_qr_field, render_qr_code};
use crate::ui::{DriverAppView, WorkspaceSection};

pub fn render_phones_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let cfg = view.runtime.config_snapshot();
    let bound_port = view.runtime.engine.bound_port();
    let phone_lan_enabled = cfg.phone_lan_enabled;
    let phone_pin = cfg.phone_pin.clone();

    if view.lan_addresses.is_empty() {
        view.lan_addresses = discover_lan_ipv4_addresses();
        if view.selected_lan_ip.is_none() {
            view.selected_lan_ip = view.lan_addresses.first().map(|a| a.ip);
        }
    }

    let selected_ip = view
        .selected_lan_ip
        .filter(|ip| view.lan_addresses.iter().any(|a| a.ip == *ip))
        .or_else(|| view.lan_addresses.first().map(|a| a.ip));

    let lan_url = selected_ip
        .map(|ip| format!("http://{ip}:{bound_port}/remote?pin={phone_pin}"))
        .unwrap_or_else(|| format!("http://<your-ip>:{bound_port}/remote?pin={phone_pin}"));

    let addrs = view.lan_addresses.clone();
    let pin_copy = phone_pin.clone();
    let url_copy = lan_url.clone();

    let lan_card = section_card(
        "Wi-Fi / Hotspot Phone Buttons",
        Some("Use smartphones as buttons over shared Wi-Fi or a phone hotspot. Works with no receiver plugged in, or mixed with physical buttons.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .w_full()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .child(
                        div()
                            .flex_1()
                            .min_w(px(0.0))
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child("Enable LAN phone remote"),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if phone_lan_enabled {
                                        "Phones can scan the QR below to join. Driver API remains loopback-only unless enabled in API & Clients."
                                    } else {
                                        "Off. Enable to bind /remote and /remote/ws for phones on your network."
                                    }),
                            ),
                    )
                    .child(toggle_switch(
                        "toggle-phone-lan",
                        phone_lan_enabled,
                        pal,
                        cx.listener(move |v, _, _, cx| {
                            let next = !phone_lan_enabled;
                            v.runtime.set_phone_lan_enabled(next);
                            if next {
                                v.lan_addresses = discover_lan_ipv4_addresses();
                                v.selected_lan_ip = v.lan_addresses.first().map(|a| a.ip);
                            }
                            cx.notify();
                        }),
                    )),
            )
            .when(phone_lan_enabled, |el| {
                el.child(
                    div()
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
                        .flex_wrap()
                        .items_start()
                        .gap_5()
                        .child(render_qr_code(&lan_url, 180.0))
                        .child(
                            div()
                                .flex_1()
                                .min_w(px(220.0))
                                .flex()
                                .flex_col()
                                .gap_2p5()
                                .child(
                                    div()
                                        .flex()
                                        .items_center()
                                        .justify_between()
                                        .gap_2()
                                        .child(kv_row("Phone URL", url_copy.clone(), pal))
                                        .child(hairline_button(
                                            "copy-phone-url",
                                            "Copy",
                                            pal,
                                            false,
                                            false,
                                            cx.listener(move |v, _, _, cx| {
                                                copy_to_clipboard(url_copy.clone(), cx);
                                                v.set_toast("Copied Phone Remote URL", cx);
                                            }),
                                        )),
                                )
                                .child(
                                    div()
                                        .flex()
                                        .items_center()
                                        .justify_between()
                                        .gap_2()
                                        .child(kv_row("Phone PIN", phone_pin.clone(), pal))
                                        .child(
                                            div()
                                                .flex()
                                                .items_center()
                                                .gap_1p5()
                                                .child(hairline_button(
                                                    "copy-phone-pin",
                                                    "Copy PIN",
                                                    pal,
                                                    false,
                                                    false,
                                                    cx.listener(move |v, _, _, cx| {
                                                        copy_to_clipboard(pin_copy.clone(), cx);
                                                        v.set_toast("Copied Phone PIN", cx);
                                                    }),
                                                ))
                                                .child(hairline_button(
                                                    "regen-phone-pin",
                                                    "New PIN",
                                                    pal,
                                                    false,
                                                    false,
                                                    cx.listener(|v, _, _, cx| {
                                                        v.runtime.update_config_async(|c| {
                                                            c.regenerate_phone_pin();
                                                        });
                                                        v.set_toast("Generated new Phone PIN", cx);
                                                        cx.notify();
                                                    }),
                                                )),
                                        ),
                                )
                                .child(
                                    div()
                                        .flex()
                                        .flex_wrap()
                                        .items_center()
                                        .gap_1p5()
                                        .children(addrs.into_iter().map(|addr| {
                                            let ip = addr.ip;
                                            let active = selected_ip == Some(ip);
                                            hairline_button(
                                                format!("lan-ip-{ip}"),
                                                format!("{} ({ip})", addr.name),
                                                pal,
                                                active,
                                                false,
                                                cx.listener(move |v, _, _, cx| {
                                                    v.selected_lan_ip = Some(ip);
                                                    cx.notify();
                                                }),
                                            )
                                        }))
                                        .child(hairline_button(
                                            "refresh-lan-ips",
                                            "Refresh IPs",
                                            pal,
                                            false,
                                            false,
                                            cx.listener(|v, _, _, cx| {
                                                v.lan_addresses = discover_lan_ipv4_addresses();
                                                v.selected_lan_ip =
                                                    v.lan_addresses.first().map(|a| a.ip);
                                                cx.notify();
                                            }),
                                        )),
                                ),
                        ),
                )
            }),
    );

    let ap_status = view.runtime.engine.phone_ap_status();
    let is_usb_connected = snap.transport.state == TransportState::Connected
        && snap.transport.kind == TransportKind::Serial;
    let fw_support = hub_fw_meets_min(
        snap.transport.hub_fw_version.as_deref(),
        MIN_HUB_FW_PHONE_AP,
    );
    let fw_unsupported = matches!(fw_support, HubFwSupport::Unsupported { .. });
    let fw_warning: Option<String> = if is_usb_connected && !ap_status.active {
        match &fw_support {
            HubFwSupport::Unsupported { current, required } => Some(format!(
                "Receiver Hub is running firmware v{current}. Wi-Fi Hotspot requires firmware v{}.{} or newer.",
                required.0, required.1
            )),
            HubFwSupport::Unknown { required } => Some(format!(
                "Receiver firmware version not detected yet. Wi-Fi Hotspot requires firmware v{}.{} or newer — update the receiver firmware if starting fails.",
                required.0, required.1
            )),
            HubFwSupport::Supported => None,
        }
    } else {
        None
    };
    let ap_ssid = if ap_status.active && !ap_status.ssid.is_empty() {
        ap_status.ssid.clone()
    } else {
        cfg.phone_ap_ssid.clone()
    };
    let ap_pass = if ap_status.active && !ap_status.password.is_empty() {
        ap_status.password.clone()
    } else {
        cfg.phone_ap_password.clone()
    };
    let ap_ip = if ap_status.ip.is_empty() {
        "192.168.4.1".to_string()
    } else {
        ap_status.ip.clone()
    };
    let wifi_qr_payload = format!(
        "WIFI:T:WPA;S:{};P:{};;",
        escape_wifi_qr_field(&ap_ssid),
        escape_wifi_qr_field(&ap_pass)
    );
    let ap_url = format!("http://{ap_ip}/");

    let ap_card = section_card(
        "Receiver Wi-Fi Hotspot (No Venue Wi-Fi Needed)",
        Some("Turns the USB-connected Receiver Hub into a standalone Channel 1 Wi-Fi access point alongside physical ESP-NOW buttons. BLE is paused while active.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .w_full()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(if ap_status.active {
                                status_pill(pal.dot_green, "Hotspot Active", pal)
                            } else if is_usb_connected && fw_unsupported {
                                status_pill(
                                    pal.dot_amber,
                                    format!(
                                        "Update to v{}.{}+",
                                        MIN_HUB_FW_PHONE_AP.0, MIN_HUB_FW_PHONE_AP.1
                                    ),
                                    pal,
                                )
                            } else if is_usb_connected {
                                status_pill(pal.dot_neutral, "Off", pal)
                            } else {
                                status_pill(pal.dot_amber, "Requires USB Serial", pal)
                            })
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(format!("SSID: {ap_ssid}")),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(hairline_button(
                                "regen-ap-pass",
                                "New Password",
                                pal,
                                false,
                                ap_status.active,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.update_config_async(|c| {
                                        c.regenerate_ap_password();
                                    });
                                    v.set_toast("Generated new Receiver AP password", cx);
                                    cx.notify();
                                }),
                            ))
                            .child(if ap_status.active {
                                hairline_button(
                                    "stop-receiver-ap",
                                    "Stop Receiver AP",
                                    pal,
                                    true,
                                    false,
                                    cx.listener(|v, _, _, cx| {
                                        v.runtime.stop_receiver_phone_ap();
                                        cx.notify();
                                    }),
                                )
                            } else {
                                primary_button(
                                    "start-receiver-ap",
                                    "Start Receiver AP",
                                    pal,
                                    !is_usb_connected || fw_unsupported,
                                    cx.listener(|v, _, _, cx| {
                                        v.runtime.start_receiver_phone_ap();
                                        cx.notify();
                                    }),
                                )
                            }),
                    ),
            )
            .when_some(fw_warning, |el, warning| {
                el.child(
                    div()
                        .w_full()
                        .flex()
                        .items_center()
                        .justify_between()
                        .gap_3()
                        .px_3()
                        .py_2p5()
                        .rounded_lg()
                        .bg(pal.surface_inset)
                        .border_1()
                        .border_color(pal.dot_amber)
                        .child(
                            div()
                                .flex_1()
                                .min_w(px(0.0))
                                .text_xs()
                                .text_color(pal.text_primary)
                                .child(warning),
                        )
                        .child(hairline_button(
                            "ap-fw-update-btn",
                            "Update Firmware",
                            pal,
                            false,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.open_workspace(WorkspaceSection::Connection, cx);
                            }),
                        )),
                )
            })
            .when_some(ap_status.error.clone(), |el, err| {
                el.child(div().text_xs().text_color(pal.dot_red).child(err))
            })
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_4()
                    .child(kv_row("Network Name", ap_ssid.clone(), pal))
                    .child(kv_row("WPA2 Password", ap_pass.clone(), pal)),
            )
            .when(ap_status.active, |el| {
                el.child(
                    div()
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
                        .flex_wrap()
                        .gap_6()
                        .child(
                            div()
                                .flex()
                                .flex_col()
                                .items_center()
                                .gap_2()
                                .child(
                                    div()
                                        .text_xs()
                                        .font_weight(gpui::FontWeight::SEMIBOLD)
                                        .text_color(pal.text_primary)
                                        .child("1. Scan to Join Wi-Fi"),
                                )
                                .child(render_qr_code(&wifi_qr_payload, 168.0))
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(pal.text_muted)
                                        .child(ap_ssid.clone()),
                                ),
                        )
                        .child(
                            div()
                                .flex()
                                .flex_col()
                                .items_center()
                                .gap_2()
                                .child(
                                    div()
                                        .text_xs()
                                        .font_weight(gpui::FontWeight::SEMIBOLD)
                                        .text_color(pal.text_primary)
                                        .child("2. Scan to Open Button"),
                                )
                                .child(render_qr_code(&ap_url, 168.0))
                                .child(
                                    div()
                                        .text_xs()
                                        .text_color(pal.text_muted)
                                        .child(ap_url.clone()),
                                ),
                        ),
                )
            }),
    );

    let phone_devices: Vec<_> = snap
        .devices
        .iter()
        .filter(|d| matches!(d.source, DeviceSource::PhoneLan | DeviceSource::PhoneHub))
        .collect();

    let phones_body: AnyElement = if phone_devices.is_empty() {
        div()
            .text_xs()
            .text_color(pal.text_secondary)
            .child("No smartphone buttons connected yet.")
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_2()
            .children(phone_devices.into_iter().map(|dev| {
                let box_id = dev.box_id;
                let source = dev.source;
                let src_label = if source == DeviceSource::PhoneLan {
                    "Wi-Fi"
                } else {
                    "Receiver AP"
                };
                let (dot, st_txt) = if !dev.online {
                    (pal.dot_amber, "Reconnecting")
                } else if dev.status == BoxStatus::Locked {
                    (pal.dot_red, "Locked")
                } else if dev.status == BoxStatus::Pressed {
                    (pal.dot_blue, "Pressed")
                } else {
                    (pal.dot_green, "Ready")
                };
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child(format!("Box {box_id}")),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(dev.name.clone().unwrap_or_else(|| "Unnamed".into())),
                            )
                            .child(status_pill(pal.dot_blue, src_label, pal))
                            .child(status_pill(dot, st_txt, pal)),
                    )
                    .child(hairline_button(
                        format!("kick-phone-{box_id}"),
                        "Disconnect",
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, cx| {
                            if source == DeviceSource::PhoneLan {
                                v.runtime.kick_phone(box_id);
                            } else {
                                v.runtime.send_operator_command(
                                    quest_driver_protocol::ClientCommand::Unregister { box_id },
                                );
                            }
                            cx.notify();
                        }),
                    ))
            }))
            .into_any_element()
    };

    let connected_card = section_card(
        "Connected Phone Buttons",
        Some("Smartphones currently occupying slots in the 1..=10 button registry.".into()),
        pal,
        phones_body,
    );

    div()
        .id("phones-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(lan_card)
        .child(ap_card)
        .child(connected_card)
        .into_any_element()
}
