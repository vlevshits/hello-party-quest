use std::sync::Arc;

use gpui::{AnyElement, Context, div, prelude::*, px};
use quest_driver_protocol::StateSnapshot;

use crate::theme::Palette;
use crate::ui::components::{
    copy_to_clipboard, hairline_button, hairline_button_icon, kv_row, primary_button_icon,
    section_card, status_pill, toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

pub fn render_api_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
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
        l.tr("WebSocket & HTTP Server", "Сервер WebSocket и HTTP"),
        Some(
            l.tr(
                "External game apps connect here to receive presses and drive LED feedback.",
                "Внешние игровые приложения подключаются сюда для получения нажатий и управления подсветкой.",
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
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .child(kv_row(
                        l.tr("Local endpoint", "Локальный адрес"),
                        local_ws.clone(),
                        pal,
                    ))
                    .child(hairline_button_icon(
                        "copy-local-ws",
                        UiIcon::Copy,
                        l.tr("Copy URL", "Копировать URL"),
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, cx| {
                            copy_to_clipboard(local_ws.clone(), cx);
                            let msg = v.l10n().tr(
                                "Copied WebSocket URL",
                                "Адрес WebSocket скопирован",
                            );
                            v.set_toast(msg, cx);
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
                            .w(px(164.0))
                            .flex_none()
                            .text_xs()
                            .text_color(pal.text_muted)
                            .child(l.tr("Server port", "Порт сервера")),
                    )
                    .child(view.port_input.clone())
                    .child(primary_button_icon(
                        "apply-port",
                        UiIcon::Check,
                        l.tr("Apply & Restart", "Применить"),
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
        l.tr("Local Network Access", "Доступ по локальной сети"),
        Some(
            l.tr(
                "Allow other devices on the same Wi-Fi or LAN to connect using an access PIN.",
                "Разрешить другим устройствам в вашей Wi-Fi/LAN сети подключаться по PIN-коду.",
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
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .child(
                        div()
                            .flex_auto()
                            .min_w(px(0.0))
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child(l.tr(
                                        "Allow local network connections",
                                        "Разрешить подключения из локальной сети",
                                    )),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if lan_enabled {
                                        l.tr(
                                            "Listening on all network interfaces; PIN required off this computer.",
                                            "Доступно на всех сетевых интерфейсах; для внешних устройств требуется PIN.",
                                        )
                                    } else {
                                        l.tr(
                                            "Restricted to this computer only (recommended).",
                                            "Доступно только с этого компьютера (рекомендуется).",
                                        )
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
                                .w_full()
                                .min_w(px(0.0))
                                .flex()
                                .items_center()
                                .justify_between()
                                .gap_2()
                                .child(kv_row(
                                    l.tr("Access PIN", "PIN доступа"),
                                    lan_pin.clone(),
                                    pal,
                                ))
                                .child(
                                    div()
                                        .flex()
                                        .items_center()
                                        .gap_2()
                                        .child(hairline_button_icon(
                                            "copy-pin",
                                            UiIcon::Copy,
                                            l.tr("Copy PIN", "Копировать PIN"),
                                            pal,
                                            false,
                                            false,
                                            cx.listener(move |v, _, _, cx| {
                                                copy_to_clipboard(pin_copy.clone(), cx);
                                                let msg = v.l10n().tr(
                                                    "Copied LAN Access PIN",
                                                    "PIN доступа скопирован",
                                                );
                                                v.set_toast(msg, cx);
                                            }),
                                        ))
                                        .child(hairline_button_icon(
                                            "regen-pin",
                                            UiIcon::Refresh,
                                            l.tr("Regenerate PIN", "Новый PIN"),
                                            pal,
                                            false,
                                            false,
                                            cx.listener(|v, _, _, cx| {
                                                v.runtime.update_config_async(|c| {
                                                    c.regenerate_pin();
                                                });
                                                let msg = v.l10n().tr(
                                                    "Generated new Access PIN",
                                                    "Сгенерирован новый PIN доступа",
                                                );
                                                v.set_toast(msg, cx);
                                                cx.notify();
                                            }),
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
                                .gap_2()
                                .child(kv_row(
                                    l.tr("LAN URL pattern", "Шаблон LAN URL"),
                                    url_copy.clone(),
                                    pal,
                                ))
                                .child(hairline_button_icon(
                                    "copy-lan-url",
                                    UiIcon::Copy,
                                    l.tr("Copy", "Копировать"),
                                    pal,
                                    false,
                                    false,
                                    cx.listener(move |v, _, _, cx| {
                                        copy_to_clipboard(url_copy.clone(), cx);
                                        let msg = v.l10n().tr(
                                            "Copied LAN URL template",
                                            "Шаблон LAN URL скопирован",
                                        );
                                        v.set_toast(msg, cx);
                                    }),
                                )),
                        ),
                )
            }),
    );

    let controller_card = section_card(
        l.tr("Active Controller", "Активный контроллер"),
        Some(
            l.tr(
                "At most one external app controls button colors and locks at a time; disconnecting restores standby.",
                "Одновременно не более одного внешнего приложения управляет подсветкой и блокировкой; при отключении включается режим ожидания.",
            )
            .into(),
        ),
        pal,
        match &snap.controller {
            Some(ctrl) => div()
                .flex()
                .flex_wrap()
                .items_center()
                .justify_between()
                .gap_2()
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(status_pill(
                            pal.dot_blue,
                            l.tr("Controlling", "Управляет"),
                            pal,
                        ))
                        .child(
                            div()
                                .text_xs()
                                .font_weight(gpui::FontWeight::SEMIBOLD)
                                .text_color(pal.text_primary)
                                .child(format!("{} ({})", ctrl.client_name, ctrl.client_id)),
                        ),
                )
                .child(hairline_button_icon(
                    "api-release-ctrl",
                    UiIcon::Unplug,
                    l.tr("Release Control", "Освободить управление"),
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
                .child(status_pill(
                    pal.dot_neutral,
                    l.tr("Unclaimed", "Свободно"),
                    pal,
                ))
                .child(
                    div()
                        .text_xs()
                        .text_color(pal.text_secondary)
                        .child(l.tr(
                            "No client currently holds hardware control.",
                            "Ни один клиент сейчас не удерживает управление.",
                        )),
                )
                .into_any_element(),
        },
    );

    let clients_body: AnyElement = if clients.is_empty() {
        div()
            .text_xs()
            .text_color(pal.text_secondary)
            .child(l.tr(
                "No external apps are currently connected.",
                "Внешние приложения сейчас не подключены.",
            ))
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
                    .flex_wrap()
                    .items_center()
                    .justify_between()
                    .gap_2()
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
                                    l.tr("Controller", "Контроллер")
                                } else {
                                    l.tr("Observer", "Наблюдатель")
                                },
                                pal,
                            )),
                    )
                    .child(if client.is_controller {
                        hairline_button_icon(
                            format!("rel-{}", client.client_id),
                            UiIcon::Unplug,
                            l.tr("Release", "Освободить"),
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
                            l.tr("Make Controller", "Передать управление"),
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
        l.tr("Connected Clients", "Подключённые клиенты"),
        Some(
            l.tr(
                "Live WebSocket game apps and monitors attached to this driver.",
                "Игровые приложения и мониторы, подключённые к драйверу по WebSocket.",
            )
            .into(),
        ),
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
