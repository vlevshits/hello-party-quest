use std::sync::Arc;

use gpui::{AnyElement, Context, div, prelude::*, px};
use quest_driver_protocol::StateSnapshot;

use crate::theme::Palette;
use crate::ui::components::{
    copy_to_clipboard, hairline_button, kv_row, primary_button, section_card, status_pill,
    toggle_switch,
};
use crate::ui::DriverAppView;

pub fn render_api_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let cfg = view.runtime.config_snapshot();
    let bound_port = view.runtime.engine.bound_port();
    let local_ws = format!("ws://127.0.0.1:{bound_port}/ws");
    let server_err = view
        .runtime
        .server_error
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();

    let clients = view.runtime.engine.connected_clients();

    let server_card = section_card(
        "WebSocket & HTTP Server",
        Some("External game apps connect here to receive presses and drive LED feedback.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .child(kv_row("Local endpoint", local_ws.clone(), pal))
                    .child(hairline_button(
                        "copy-local-ws",
                        "Copy URL",
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, cx| {
                            copy_to_clipboard(local_ws.clone(), cx);
                            v.set_toast("Copied WebSocket URL", cx);
                        }),
                    )),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(
                        div()
                            .w(px(148.0))
                            .flex_none()
                            .text_xs()
                            .text_color(pal.text_muted)
                            .child("Server port"),
                    )
                    .child(view.port_input.clone())
                    .child(primary_button(
                        "apply-port",
                        "Apply & Restart",
                        pal,
                        false,
                        cx.listener(|v, _, _, cx| v.apply_port_setting(cx)),
                    )),
            )
            .when_some(server_err, |el, err| {
                el.child(
                    div()
                        .text_xs()
                        .text_color(pal.dot_red)
                        .child(err),
                )
            }),
    );

    let lan_enabled = cfg.lan_enabled;
    let lan_pin = cfg.lan_pin.clone();
    let lan_url = format!("ws://<this-computer-ip>:{bound_port}/ws?token={lan_pin}");

    let lan_card = section_card(
        "Local Network Access",
        Some("Allow other devices on the same Wi-Fi or LAN to connect using an access PIN.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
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
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child("Allow local network connections"),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if lan_enabled {
                                        "Listening on all network interfaces; PIN required off this computer."
                                    } else {
                                        "Restricted to this computer only (recommended)."
                                    }),
                            ),
                    )
                    .child(toggle_switch(
                        "toggle-lan",
                        lan_enabled,
                        pal,
                        cx.listener(move |v, _, _, cx| {
                            let next = !lan_enabled;
                            v.runtime.update_config_async(move |c| c.lan_enabled = next);
                            v.runtime.restart_server();
                            cx.notify();
                        }),
                    )),
            )
            .when(lan_enabled, |el| {
                let pin_copy = lan_pin.clone();
                let url_copy = lan_url.clone();
                el.child(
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
                                .child(kv_row("Access PIN", lan_pin.clone(), pal))
                                .child(
                                    div()
                                        .flex()
                                        .items_center()
                                        .gap_2()
                                        .child(hairline_button(
                                            "copy-pin",
                                            "Copy PIN",
                                            pal,
                                            false,
                                            false,
                                            cx.listener(move |v, _, _, cx| {
                                                copy_to_clipboard(pin_copy.clone(), cx);
                                                v.set_toast("Copied LAN Access PIN", cx);
                                            }),
                                        ))
                                        .child(hairline_button(
                                            "regen-pin",
                                            "Regenerate PIN",
                                            pal,
                                            false,
                                            false,
                                            cx.listener(|v, _, _, cx| {
                                                v.runtime.update_config_async(|c| {
                                                    c.regenerate_pin();
                                                });
                                                v.set_toast("Generated new Access PIN", cx);
                                                cx.notify();
                                            }),
                                        )),
                                ),
                        )
                        .child(
                            div()
                                .flex()
                                .items_center()
                                .justify_between()
                                .child(kv_row("LAN URL pattern", url_copy.clone(), pal))
                                .child(hairline_button(
                                    "copy-lan-url",
                                    "Copy",
                                    pal,
                                    false,
                                    false,
                                    cx.listener(move |v, _, _, cx| {
                                        copy_to_clipboard(url_copy.clone(), cx);
                                        v.set_toast("Copied LAN URL template", cx);
                                    }),
                                )),
                        ),
                )
            }),
    );

    let controller_card = section_card(
        "Active Controller",
        Some("At most one external app controls button colors and locks at a time; disconnecting restores standby.".into()),
        pal,
        match &snap.controller {
            Some(ctrl) => div()
                .flex()
                .items_center()
                .justify_between()
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(status_pill(pal.dot_blue, "Controlling", pal))
                        .child(
                            div()
                                .text_xs()
                                .font_weight(gpui::FontWeight::SEMIBOLD)
                                .text_color(pal.text_primary)
                                .child(format!("{} ({})", ctrl.client_name, ctrl.client_id)),
                        ),
                )
                .child(hairline_button(
                    "api-release-ctrl",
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
                ))
                .into_any_element(),
            None => div()
                .flex()
                .items_center()
                .gap_2()
                .child(status_pill(pal.dot_neutral, "Unclaimed", pal))
                .child(
                    div()
                        .text_xs()
                        .text_color(pal.text_secondary)
                        .child("No client currently holds hardware control."),
                )
                .into_any_element(),
        },
    );

    let clients_body: AnyElement = if clients.is_empty() {
        div()
            .text_xs()
            .text_color(pal.text_secondary)
            .child("No external apps are currently connected.")
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_2()
            .children(clients.into_iter().map(|client| {
                let cid = client.client_id.clone();
                let cid_promote = cid.clone();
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
                                    .child(client.client_name),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_muted)
                                    .child(cid),
                            )
                            .child(status_pill(
                                if client.is_controller {
                                    pal.dot_blue
                                } else {
                                    pal.dot_neutral
                                },
                                if client.is_controller {
                                    "Controller"
                                } else {
                                    "Observer"
                                },
                                pal,
                            )),
                    )
                    .child(if client.is_controller {
                        hairline_button(
                            format!("rel-{}", client.client_id),
                            "Release",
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
                        )
                    } else {
                        hairline_button(
                            format!("prom-{}", client.client_id),
                            "Make Controller",
                            pal,
                            false,
                            false,
                            cx.listener(move |v, _, _, cx| {
                                let engine = Arc::clone(&v.runtime.engine);
                                let id = cid_promote.clone();
                                v.runtime.tokio_rt.spawn(async move {
                                    let _ = engine.promote_controller(&id).await;
                                });
                                cx.notify();
                            }),
                        )
                    })
            }))
            .into_any_element()
    };

    let clients_card = section_card(
        "Connected Clients",
        Some("Live WebSocket game apps and monitors attached to this driver.".into()),
        pal,
        clients_body,
    );

    div()
        .id("api-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(server_card)
        .child(lan_card)
        .child(controller_card)
        .child(clients_card)
        .into_any_element()
}
