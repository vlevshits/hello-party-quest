use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{StateSnapshot, TransportKind, TransportState};

use crate::theme::{Palette, ThemeMode};
use crate::ui::components::{
    hairline_button, kv_row, primary_button, section_card, status_pill, toggle_switch,
};
use crate::ui::ota_card::render_ota_card;
use crate::ui::DriverAppView;

pub fn render_connection_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let cfg = view.runtime.config_snapshot();
    let is_connected = snap.transport.state == TransportState::Connected;

    let status_row = div()
        .flex()
        .items_center()
        .justify_between()
        .child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .child(status_pill(
                    match snap.transport.state {
                        TransportState::Connected => pal.dot_green,
                        TransportState::TestMode => pal.dot_amber,
                        TransportState::Connecting | TransportState::Reconnecting => pal.dot_blue,
                        TransportState::Disconnected => pal.dot_neutral,
                    },
                    match snap.transport.state {
                        TransportState::Connected => "USB / Bluetooth Connected",
                        TransportState::TestMode => "Virtual Test Mode",
                        TransportState::Connecting => "Connecting",
                        TransportState::Reconnecting => "Reconnecting",
                        TransportState::Disconnected => "Disconnected",
                    },
                    pal,
                ))
                .when_some(snap.transport.target.as_ref(), |el, tgt| {
                    el.child(div().text_xs().text_color(pal.text_secondary).child(tgt.clone()))
                }),
        )
        .when(
            snap.transport.state != TransportState::Disconnected,
            |el| {
                el.child(hairline_button(
                    "conn-disconnect",
                    "Disconnect",
                    pal,
                    false,
                    false,
                    cx.listener(|v, _, _, cx| {
                        v.runtime.disconnect_transport();
                        cx.notify();
                    }),
                ))
            },
        );

    let serial_ports_list: AnyElement = if view.serial_ports.is_empty() {
        div()
            .text_xs()
            .text_color(pal.text_muted)
            .child("No USB serial ports detected. Click Refresh after plugging in the Receiver Hub.")
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .children(view.serial_ports.iter().map(|port| {
                let pname = port.port_name.clone();
                let dname = port.display_name.clone();
                let active_this = is_connected
                    && snap.transport.kind == TransportKind::Serial
                    && snap.transport.target.as_deref() == Some(pname.as_str());
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(if active_this {
                        pal.accent
                    } else {
                        pal.border_subtle
                    })
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child(dname.clone()),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_muted)
                                    .child(pname.clone()),
                            ),
                    )
                    .child(if active_this {
                        hairline_button(
                            SharedString::from(format!("ser-disc-{pname}")),
                            "Disconnect",
                            pal,
                            true,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.runtime.disconnect_transport();
                                cx.notify();
                            }),
                        )
                    } else {
                        primary_button(
                            SharedString::from(format!("ser-conn-{pname}")),
                            "Connect",
                            pal,
                            false,
                            cx.listener(move |v, _, _, cx| {
                                v.runtime.connect_serial(pname.clone(), Some(dname.clone()));
                                cx.notify();
                            }),
                        )
                    })
            }))
            .into_any_element()
    };

    let ble_list: AnyElement = if view.ble_devices.is_empty() {
        div()
            .text_xs()
            .text_color(pal.text_muted)
            .child(
                view.ble_scan_error
                    .clone()
                    .unwrap_or_else(|| "Scan to discover nearby QuestHub-Receiver Bluetooth peripherals.".to_string()),
            )
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .children(view.ble_devices.iter().map(|dev| {
                let id = dev.id.clone();
                let name = dev.name.clone();
                let rssi = dev
                    .rssi
                    .map(|r| format!("{r} dBm"))
                    .unwrap_or_else(|| "Signal ready".to_string());
                let active_this = is_connected
                    && snap.transport.kind == TransportKind::Ble
                    && snap.transport.target.as_deref() == Some(id.as_str());
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(if active_this {
                        pal.accent
                    } else {
                        pal.border_subtle
                    })
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child(name.clone()),
                            )
                            .child(div().text_xs().text_color(pal.text_muted).child(rssi)),
                    )
                    .child(if active_this {
                        hairline_button(
                            SharedString::from(format!("ble-disc-{id}")),
                            "Disconnect",
                            pal,
                            true,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.runtime.disconnect_transport();
                                cx.notify();
                            }),
                        )
                    } else {
                        primary_button(
                            SharedString::from(format!("ble-conn-{id}")),
                            "Connect",
                            pal,
                            false,
                            cx.listener(move |v, _, _, cx| {
                                v.runtime.connect_ble(id.clone(), Some(name.clone()));
                                cx.notify();
                            }),
                        )
                    })
            }))
            .into_any_element()
    };

    let tm_count = cfg.test_mode_box_count;
    let test_mode = snap.test_mode;
    let hardware_card = section_card(
        "Hardware Connection",
        Some("Switch cleanly between USB Serial, Bluetooth LE, and hardware-free Virtual Test Mode.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_4()
            .child(status_row)
            .child(
                div()
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child("USB Serial Receiver"),
                            )
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap_2()
                                    .when(cfg!(target_os = "windows"), |el| {
                                        el.child(hairline_button(
                                            "toggle-all-com",
                                            if view.show_all_com_ports {
                                                "USB Ports Only"
                                            } else {
                                                "Show All COM Ports"
                                            },
                                            pal,
                                            view.show_all_com_ports,
                                            false,
                                            cx.listener(|v, _, _, cx| {
                                                v.show_all_com_ports = !v.show_all_com_ports;
                                                v.refresh_serial_ports(cx);
                                            }),
                                        ))
                                    })
                                    .child(hairline_button(
                                        "refresh-serial",
                                        "Refresh Ports",
                                        pal,
                                        false,
                                        false,
                                        cx.listener(|v, _, _, cx| v.refresh_serial_ports(cx)),
                                    )),
                            ),
                    )
                    .child(serial_ports_list),
            )
            .child(
                div()
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child("Bluetooth LE Receiver"),
                            )
                            .child(hairline_button(
                                "scan-ble",
                                if view.ble_scanning {
                                    "Scanning (2s)..."
                                } else {
                                    "Scan Bluetooth"
                                },
                                pal,
                                false,
                                view.ble_scanning,
                                cx.listener(|v, _, _, cx| v.trigger_ble_scan(cx)),
                            )),
                    )
                    .child(ble_list),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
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
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child("Virtual Test Mode"),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(format!("Simulate {tm_count} interactive button boxes without physical hardware.")),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(hairline_button(
                                "tm-dec",
                                "-",
                                pal,
                                false,
                                tm_count <= 1,
                                cx.listener(move |v, _, _, cx| {
                                    let next = tm_count.saturating_sub(1).max(1);
                                    v.runtime.set_test_mode(test_mode, Some(next));
                                    cx.notify();
                                }),
                            ))
                            .child(
                                div()
                                    .px_2()
                                    .text_xs()
                                    .text_color(pal.text_primary)
                                    .child(format!("{tm_count} boxes")),
                            )
                            .child(hairline_button(
                                "tm-inc",
                                "+",
                                pal,
                                false,
                                tm_count >= 10,
                                cx.listener(move |v, _, _, cx| {
                                    let next = (tm_count + 1).min(10);
                                    v.runtime.set_test_mode(test_mode, Some(next));
                                    cx.notify();
                                }),
                            ))
                            .child(toggle_switch(
                                "toggle-test-mode",
                                test_mode,
                                pal,
                                cx.listener(move |v, _, _, cx| {
                                    v.runtime.set_test_mode(!test_mode, None);
                                    cx.notify();
                                }),
                            )),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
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
                                    .child("Auto-reconnect on cable or Bluetooth drop"),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child("Automatically resumes the last Receiver Hub link with backoff."),
                            ),
                    )
                    .child(toggle_switch(
                        "toggle-auto-reconnect",
                        cfg.auto_reconnect,
                        pal,
                        cx.listener(move |v, _, _, cx| {
                            let next = !cfg.auto_reconnect;
                            v.runtime.update_config_async(move |c| c.auto_reconnect = next);
                            cx.notify();
                        }),
                    )),
            )
            .child({
                let can_forget_all = snap.transport.state != TransportState::Disconnected
                    && !snap.devices.is_empty();
                let show_confirm = view.confirm_forget_all && can_forget_all;

                div()
                    .w_full()
                    .min_w(px(0.0))
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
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
                                    .child("Forget all paired buttons"),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if show_confirm {
                                        "Removes all paired buttons and saved names from the Receiver Hub."
                                    } else {
                                        "Wipes paired boxes and custom names so you can re-pair from scratch."
                                    }),
                            ),
                    )
                    .child(if show_confirm {
                        div()
                            .flex_none()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(hairline_button(
                                "conn-forget-cancel",
                                "Cancel",
                                pal,
                                false,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.confirm_forget_all = false;
                                    cx.notify();
                                }),
                            ))
                            .child(primary_button(
                                "conn-forget-confirm",
                                "Confirm Forget All",
                                pal,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.forget_all_devices();
                                    v.ota_selected_boxes.clear();
                                    v.confirm_forget_all = false;
                                    v.set_toast(
                                        "Cleared all paired buttons — press any button to pair again",
                                        cx,
                                    );
                                }),
                            ))
                            .into_any_element()
                    } else {
                        hairline_button(
                            "conn-forget-all",
                            "Forget All",
                            pal,
                            false,
                            !can_forget_all,
                            cx.listener(|v, _, _, cx| {
                                v.confirm_forget_all = true;
                                cx.notify();
                            }),
                        )
                    })
            }),
    );

    let ota_card = render_ota_card(view, snap, pal, cx);

    let current_theme = ThemeMode::from_config_str(&cfg.theme);
    let cfg_path_str = view
        .runtime
        .config_path
        .as_ref()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|| "Default in-memory configuration".to_string());

    let app_card = section_card(
        "Application",
        None,
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child("Appearance"),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1p5()
                            .children([ThemeMode::System, ThemeMode::Dark, ThemeMode::Light].into_iter().map(
                                |mode| {
                                    hairline_button(
                                        format!("theme-{}", mode.as_config_str()),
                                        mode.label(),
                                        pal,
                                        current_theme == mode,
                                        false,
                                        cx.listener(move |v, _, _, cx| {
                                            v.runtime.update_config_async(move |c| {
                                                c.theme = mode.as_config_str().to_string();
                                            });
                                            cx.notify();
                                        }),
                                    )
                                },
                            )),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .child(
                        div()
                            .flex_1()
                            .min_w(px(0.0))
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child("Check for GitHub firmware releases on startup"),
                    )
                    .child(toggle_switch(
                        "toggle-startup-updates",
                        cfg.check_updates_on_startup,
                        pal,
                        cx.listener(move |v, _, _, cx| {
                            let next = !cfg.check_updates_on_startup;
                            v.runtime.update_config_async(move |c| {
                                c.check_updates_on_startup = next;
                            });
                            cx.notify();
                        }),
                    )),
            )
            .child(kv_row("Settings file", cfg_path_str, pal)),
    );

    let _ = Arc::strong_count(&view.runtime);

    div()
        .id("connection-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(hardware_card)
        .child(ota_card)
        .child(app_card)
        .into_any_element()
}
