use std::sync::Arc;

use gpui::{AnyElement, Context, SharedString, div, prelude::*, px};
use quest_driver_protocol::{ClientCommand, StateSnapshot, TransportKind, TransportState};

use crate::i18n::Language;
use crate::theme::{Palette, ThemeMode};
use crate::ui::components::{
    hairline_button, hairline_button_icon, kv_row, primary_button_icon, section_card, status_pill,
    toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::ota_card::render_ota_card;
use crate::ui::DriverAppView;

pub fn render_connection_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let cfg = view.runtime.config_snapshot();
    let is_connected = snap.transport.state == TransportState::Connected;

    let status_row = div()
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
                    match snap.transport.state {
                        TransportState::Connected => pal.dot_green,
                        TransportState::TestMode => pal.dot_amber,
                        TransportState::Connecting | TransportState::Reconnecting => pal.dot_blue,
                        TransportState::Disconnected => pal.dot_neutral,
                    },
                    match snap.transport.state {
                        TransportState::Connected => {
                            l.tr("USB / Bluetooth Connected", "USB / Bluetooth подключён")
                        }
                        TransportState::TestMode => {
                            l.tr("Virtual Test Mode", "Виртуальный тестовый режим")
                        }
                        TransportState::Connecting => l.tr("Connecting", "Подключение"),
                        TransportState::Reconnecting => l.tr("Reconnecting", "Переподключение"),
                        TransportState::Disconnected => l.tr("Disconnected", "Отключено"),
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
                el.child(hairline_button_icon(
                    "conn-disconnect",
                    UiIcon::Unplug,
                    l.tr("Disconnect", "Отключить"),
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
            .child(l.tr(
                "No USB serial ports detected. Click Refresh after plugging in the Receiver Hub.",
                "USB-порты не обнаружены. Подключите приемник и нажмите «Обновить порты».",
            ))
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
                        hairline_button_icon(
                            SharedString::from(format!("ser-disc-{pname}")),
                            UiIcon::Unplug,
                            l.tr("Disconnect", "Отключить"),
                            pal,
                            true,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.runtime.disconnect_transport();
                                cx.notify();
                            }),
                        )
                    } else {
                        primary_button_icon(
                            SharedString::from(format!("ser-conn-{pname}")),
                            UiIcon::Plug,
                            l.tr("Connect", "Подключить"),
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
            .child(view.ble_scan_error.clone().unwrap_or_else(|| {
                l.tr(
                    "Scan to discover nearby QuestHub-Receiver Bluetooth peripherals.",
                    "Нажмите «Поиск Bluetooth», чтобы найти ближайшие приемники QuestHub-Receiver.",
                )
                .to_string()
            }))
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
                    .unwrap_or_else(|| l.tr("Signal ready", "Сигнал готов").to_string());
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
                        hairline_button_icon(
                            SharedString::from(format!("ble-disc-{id}")),
                            UiIcon::Unplug,
                            l.tr("Disconnect", "Отключить"),
                            pal,
                            true,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.runtime.disconnect_transport();
                                cx.notify();
                            }),
                        )
                    } else {
                        primary_button_icon(
                            SharedString::from(format!("ble-conn-{id}")),
                            UiIcon::Bluetooth,
                            l.tr("Connect", "Подключить"),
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
        l.tr("Hardware Connection", "Подключение оборудования"),
        Some(
            l.tr(
                "Switch cleanly between USB Serial, Bluetooth LE, and hardware-free Virtual Test Mode.",
                "Переключайтесь между USB Serial, Bluetooth LE и тестовым режимом без железа.",
            )
            .into(),
        ),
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
                                    .child(l.tr("USB Serial Receiver", "Приемник USB Serial")),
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
                                                l.tr("USB Ports Only", "Только USB-порты")
                                            } else {
                                                l.tr("Show All COM Ports", "Все COM-порты")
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
                                    .child(hairline_button_icon(
                                        "refresh-serial",
                                        UiIcon::Refresh,
                                        l.tr("Refresh Ports", "Обновить порты"),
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
                                    .child(l.tr("Bluetooth LE Receiver", "Приемник Bluetooth LE")),
                            )
                            .child(hairline_button_icon(
                                "scan-ble",
                                UiIcon::Bluetooth,
                                if view.ble_scanning {
                                    l.tr("Scanning (2s)...", "Поиск (2 с)...")
                                } else {
                                    l.tr("Scan Bluetooth", "Поиск Bluetooth")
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
                            .flex_auto()
                            .min_w(px(0.0))
                            .flex()
                            .flex_col()
                            .gap_0p5()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child(l.tr("Virtual Test Mode", "Тестовый режим")),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(match l.lang() {
                                        Language::En => format!(
                                            "Simulate {tm_count} interactive button boxes without physical hardware."
                                        ),
                                        Language::Ru => format!(
                                            "Имитация {} без физического оборудования.",
                                            l.plural_boxes_genitive(tm_count as usize)
                                        ),
                                    }),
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
                                    .flex_none()
                                    .px_2()
                                    .whitespace_nowrap()
                                    .text_xs()
                                    .text_color(pal.text_primary)
                                    .child(l.plural_boxes(tm_count as usize)),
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
                                        "Auto-reconnect on cable or Bluetooth drop",
                                        "Автопереподключение при обрыве USB или Bluetooth",
                                    )),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(l.tr(
                                        "Automatically resumes the last Receiver Hub link with backoff.",
                                        "Автоматически восстанавливает связь с последним приемником.",
                                    )),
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
                                        "Forget all paired buttons",
                                        "Забыть все привязанные кнопки",
                                    )),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if show_confirm {
                                        l.tr(
                                            "Removes all paired buttons and saved names from the Receiver Hub.",
                                            "Удалит все привязанные кнопки и их имена из приемника.",
                                        )
                                    } else {
                                        l.tr(
                                            "Wipes paired boxes and custom names so you can re-pair from scratch.",
                                            "Очистит привязки и имена, чтобы привязать кнопки заново.",
                                        )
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
                                l.tr("Cancel", "Отмена"),
                                pal,
                                false,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.confirm_forget_all = false;
                                    cx.notify();
                                }),
                            ))
                            .child(primary_button_icon(
                                "conn-forget-confirm",
                                UiIcon::Trash,
                                l.tr("Confirm Forget All", "Подтвердить очистку"),
                                pal,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.forget_all_devices();
                                    v.ota_selected_boxes.clear();
                                    v.confirm_forget_all = false;
                                    let msg = v.l10n().tr(
                                        "Cleared all paired buttons — press any button to pair again",
                                        "Все привязки очищены — нажмите любую кнопку для повторной привязки",
                                    );
                                    v.set_toast(msg, cx);
                                }),
                            ))
                            .into_any_element()
                    } else {
                        hairline_button_icon(
                            "conn-forget-all",
                            UiIcon::Trash,
                            l.tr("Forget All", "Забыть все"),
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

    let radio_card = if is_connected || snap.test_mode {
        snap.transport.hub_radio.as_ref().map(|radio| {
            let pairing_open = radio.pairing_open;
            section_card(
                l.tr("Hub Radio (ESP-NOW)", "Радиоканал приемника (ESP-NOW)"),
                Some(
                    l.tr(
                        "Dynamic discovery uses the Receiver Hub's factory MAC and cleanest Wi-Fi channel.",
                        "Динамическое обнаружение использует заводской MAC и самый свободный канал Wi-Fi.",
                    )
                    .into(),
                ),
                pal,
                div()
                    .flex()
                    .flex_col()
                    .gap_2p5()
                    .child(kv_row(
                        l.tr("Real MAC", "MAC-адрес"),
                        radio.mac.clone(),
                        pal,
                    ))
                    .child(kv_row(
                        l.tr("Active Channel", "Активный канал"),
                        format!("CH {}", radio.channel),
                        pal,
                    ))
                    .child(
                        div()
                            .pt_2()
                            .border_t_1()
                            .border_color(pal.border_subtle)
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
                                    .child(
                                        div()
                                            .text_xs()
                                            .font_weight(gpui::FontWeight::MEDIUM)
                                            .text_color(pal.text_primary)
                                            .child(l.tr("Open Pairing", "Разрешить привязку")),
                                    )
                                    .child(toggle_switch(
                                        "hub-pairing-toggle",
                                        pairing_open,
                                        pal,
                                        cx.listener(move |v, _, _, cx| {
                                            v.runtime.send_operator_command(
                                                ClientCommand::SetPairingMode {
                                                    open: !pairing_open,
                                                },
                                            );
                                            cx.notify();
                                        }),
                                    )),
                            )
                            .child(hairline_button_icon(
                                "hub-scan-channel",
                                UiIcon::Refresh,
                                l.tr("Scan Clean Channel", "Найти чистый канал"),
                                pal,
                                false,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime
                                        .send_operator_command(ClientCommand::ScanChannel);
                                    cx.notify();
                                }),
                            )),
                    ),
            )
        })
    } else {
        None
    };

    let ota_card = render_ota_card(view, snap, pal, cx);

    let current_theme = ThemeMode::from_config_str(&cfg.theme);
    let current_lang = l.lang();
    let cfg_path_str = view
        .runtime
        .config_path
        .as_ref()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|| {
            l.tr(
                "Default in-memory configuration",
                "Конфигурация по умолчанию (в памяти)",
            )
            .to_string()
        });

    let app_card = section_card(
        l.tr("Application", "Приложение"),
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
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child(l.tr("Language", "Язык")),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1p5()
                            .children([Language::En, Language::Ru].into_iter().map(|lang_opt| {
                                hairline_button_icon(
                                    format!("lang-{}", lang_opt.as_config_str()),
                                    UiIcon::Globe,
                                    lang_opt.native_label(),
                                    pal,
                                    current_lang == lang_opt,
                                    false,
                                    cx.listener(move |v, _, _, cx| {
                                        v.set_language(lang_opt, cx);
                                    }),
                                )
                            })),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child(l.tr("Appearance", "Тема")),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1p5()
                            .children(
                                [ThemeMode::System, ThemeMode::Dark, ThemeMode::Light]
                                    .into_iter()
                                    .map(|mode| {
                                        let label = match mode {
                                            ThemeMode::System => l.tr("System", "Системная"),
                                            ThemeMode::Dark => l.tr("Dark", "Тёмная"),
                                            ThemeMode::Light => l.tr("Light", "Светлая"),
                                        };
                                        hairline_button(
                                            format!("theme-{}", mode.as_config_str()),
                                            label,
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
                                    }),
                            ),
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
                            .child(l.tr(
                                "Check for GitHub firmware releases on startup",
                                "Проверять обновления прошивок на GitHub при запуске",
                            )),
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
            .child(kv_row(l.tr("Settings file", "Файл настроек"), cfg_path_str, pal)),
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
        .when_some(radio_card, |el, card| el.child(card))
        .child(ota_card)
        .child(app_card)
        .into_any_element()
}
