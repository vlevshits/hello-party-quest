use gpui::{div, prelude::*, px, AnyElement, Context};
use quest_driver_core::{
    discover_lan_ipv4_addresses, hub_fw_meets_min, HubFwSupport, MIN_HUB_FW_PHONE_AP,
};
use quest_driver_protocol::{BoxStatus, DeviceSource, StateSnapshot, TransportKind, TransportState};

use crate::i18n::Language;
use crate::theme::Palette;
use crate::ui::components::{
    copy_to_clipboard, hairline_button, hairline_button_icon, kv_row, primary_button_icon,
    section_card, status_pill, toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::qr::{escape_wifi_qr_field, render_qr_code};
use crate::ui::{DriverAppView, WorkspaceSection};

pub fn render_phones_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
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

    let lang_code = l.lang().as_config_str();
    let lan_url = selected_ip
        .map(|ip| format!("http://{ip}:{bound_port}/remote?pin={phone_pin}&lang={lang_code}"))
        .unwrap_or_else(|| {
            format!("http://<your-ip>:{bound_port}/remote?pin={phone_pin}&lang={lang_code}")
        });

    let addrs = view.lan_addresses.clone();
    let pin_copy = phone_pin.clone();
    let url_copy = lan_url.clone();

    let lan_card = section_card(
        l.tr("Wi-Fi / Hotspot Phone Buttons", "Смартфоны по Wi-Fi / точке доступа"),
        Some(
            l.tr(
                "Use smartphones as buttons over shared Wi-Fi or a phone hotspot. Works with no receiver plugged in, or mixed with physical buttons.",
                "Используйте смартфоны как кнопки в общей Wi-Fi сети или через точку доступа телефона. Работает без приемника или вместе с физическими кнопками.",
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
                                        "Enable LAN phone remote",
                                        "Включить удалённые кнопки по LAN",
                                    )),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(if phone_lan_enabled {
                                        l.tr(
                                            "Phones can scan the QR below to join. Driver API remains loopback-only unless enabled in API & Clients.",
                                            "Смартфоны могут подключиться по QR-коду ниже. API драйвера остаётся локальным, если не включён в «API и клиенты».",
                                        )
                                    } else {
                                        l.tr(
                                            "Off. Enable to bind /remote and /remote/ws for phones on your network.",
                                            "Выключено. Включите для доступа к /remote и /remote/ws в локальной сети.",
                                        )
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
                        .w_full()
                        .min_w(px(0.0))
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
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
                                        .w_full()
                                        .min_w(px(0.0))
                                        .flex()
                                        .items_center()
                                        .gap_2()
                                        .child(
                                            div()
                                                .w(px(108.0))
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.text_muted)
                                                .child(l.tr("Phone URL", "Адрес пульта")),
                                        )
                                        .child(
                                            div()
                                                .flex_1()
                                                .min_w(px(0.0))
                                                .overflow_hidden()
                                                .whitespace_nowrap()
                                                .text_xs()
                                                .font_weight(gpui::FontWeight::MEDIUM)
                                                .text_color(pal.text_primary)
                                                .child(url_copy.clone()),
                                        )
                                        .child(hairline_button_icon(
                                            "copy-phone-url",
                                            UiIcon::Copy,
                                            l.tr("Copy", "Копировать"),
                                            pal,
                                            false,
                                            false,
                                            cx.listener(move |v, _, _, cx| {
                                                copy_to_clipboard(url_copy.clone(), cx);
                                                let msg = v.l10n().tr(
                                                    "Copied Phone Remote URL",
                                                    "Адрес пульта скопирован",
                                                );
                                                v.set_toast(msg, cx);
                                            }),
                                        )),
                                )
                                .child(
                                    div()
                                        .w_full()
                                        .min_w(px(0.0))
                                        .flex()
                                        .items_center()
                                        .gap_2()
                                        .child(
                                            div()
                                                .w(px(108.0))
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.text_muted)
                                                .child(l.tr("Phone PIN", "PIN-код")),
                                        )
                                        .child(
                                            div()
                                                .flex_1()
                                                .min_w(px(0.0))
                                                .text_xs()
                                                .font_weight(gpui::FontWeight::MEDIUM)
                                                .text_color(pal.text_primary)
                                                .child(phone_pin.clone()),
                                        )
                                        .child(
                                            div()
                                                .flex_none()
                                                .flex()
                                                .items_center()
                                                .gap_1p5()
                                                .child(hairline_button_icon(
                                                    "copy-phone-pin",
                                                    UiIcon::Copy,
                                                    l.tr("Copy PIN", "Копировать PIN"),
                                                    pal,
                                                    false,
                                                    false,
                                                    cx.listener(move |v, _, _, cx| {
                                                        copy_to_clipboard(pin_copy.clone(), cx);
                                                        let msg = v.l10n().tr(
                                                            "Copied Phone PIN",
                                                            "PIN-код скопирован",
                                                        );
                                                        v.set_toast(msg, cx);
                                                    }),
                                                ))
                                                .child(hairline_button_icon(
                                                    "regen-phone-pin",
                                                    UiIcon::Refresh,
                                                    l.tr("New PIN", "Новый PIN"),
                                                    pal,
                                                    false,
                                                    false,
                                                    cx.listener(|v, _, _, cx| {
                                                        v.runtime.update_config_async(|c| {
                                                            c.regenerate_phone_pin();
                                                        });
                                                        let msg = v.l10n().tr(
                                                            "Generated new Phone PIN",
                                                            "Сгенерирован новый PIN-код",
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
                                        .overflow_hidden()
                                        .flex()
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
                                        .child(hairline_button_icon(
                                            "refresh-lan-ips",
                                            UiIcon::Refresh,
                                            l.tr("Refresh IPs", "Обновить IP"),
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
            HubFwSupport::Unsupported { current, required } => Some(match l.lang() {
                Language::En => format!(
                    "Receiver Hub is running firmware v{current}. Wi-Fi Hotspot requires firmware v{}.{} or newer.",
                    required.0, required.1
                ),
                Language::Ru => format!(
                    "У приемника установлена прошивка v{current}. Для Wi-Fi точки доступа требуется версия v{}.{} или новее.",
                    required.0, required.1
                ),
            }),
            HubFwSupport::Unknown { required } => Some(match l.lang() {
                Language::En => format!(
                    "Receiver firmware version not detected yet. Wi-Fi Hotspot requires firmware v{}.{} or newer — update the receiver firmware if starting fails.",
                    required.0, required.1
                ),
                Language::Ru => format!(
                    "Версия прошивки приемника пока не определена. Для Wi-Fi точки доступа требуется v{}.{} или новее — обновите прошивку при ошибке запуска.",
                    required.0, required.1
                ),
            }),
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
    let ap_url = format!("http://{ap_ip}/?lang={lang_code}");

    let ap_card = section_card(
        l.tr(
            "Receiver Wi-Fi Hotspot (No Venue Wi-Fi Needed)",
            "Точка доступа приемника (без внешнего Wi-Fi)",
        ),
        Some(
            l.tr(
                "Turns the USB-connected Receiver Hub into a standalone Channel 1 Wi-Fi access point alongside physical ESP-NOW buttons. BLE is paused while active.",
                "Превращает подключённый по USB приемник в автономную точку доступа Wi-Fi (канал 1) вместе с физическими кнопками ESP-NOW. BLE приостанавливается на время работы.",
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
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(if ap_status.active {
                                status_pill(
                                    pal.dot_green,
                                    l.tr("Hotspot Active", "Точка активна"),
                                    pal,
                                )
                            } else if is_usb_connected && fw_unsupported {
                                status_pill(
                                    pal.dot_amber,
                                    match l.lang() {
                                        Language::En => format!(
                                            "Update to v{}.{}+",
                                            MIN_HUB_FW_PHONE_AP.0, MIN_HUB_FW_PHONE_AP.1
                                        ),
                                        Language::Ru => format!(
                                            "Нужна v{}.{}+",
                                            MIN_HUB_FW_PHONE_AP.0, MIN_HUB_FW_PHONE_AP.1
                                        ),
                                    },
                                    pal,
                                )
                            } else if is_usb_connected {
                                status_pill(pal.dot_neutral, l.tr("Off", "Выкл"), pal)
                            } else {
                                status_pill(
                                    pal.dot_amber,
                                    l.tr("Requires USB Serial", "Нужен USB Serial"),
                                    pal,
                                )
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
                            .child(hairline_button_icon(
                                "regen-ap-pass",
                                UiIcon::Refresh,
                                l.tr("New Password", "Новый пароль"),
                                pal,
                                false,
                                ap_status.active,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.update_config_async(|c| {
                                        c.regenerate_ap_password();
                                    });
                                    let msg = v.l10n().tr(
                                        "Generated new Receiver AP password",
                                        "Сгенерирован новый пароль точки доступа",
                                    );
                                    v.set_toast(msg, cx);
                                    cx.notify();
                                }),
                            ))
                            .child(if ap_status.active {
                                hairline_button_icon(
                                    "stop-receiver-ap",
                                    UiIcon::Unplug,
                                    l.tr("Stop Receiver AP", "Остановить AP"),
                                    pal,
                                    true,
                                    false,
                                    cx.listener(|v, _, _, cx| {
                                        v.runtime.stop_receiver_phone_ap();
                                        cx.notify();
                                    }),
                                )
                            } else {
                                primary_button_icon(
                                    "start-receiver-ap",
                                    UiIcon::Wifi,
                                    l.tr("Start Receiver AP", "Запустить AP"),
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
                                .flex_auto()
                                .min_w(px(0.0))
                                .text_xs()
                                .text_color(pal.text_primary)
                                .child(warning),
                        )
                        .child(hairline_button_icon(
                            "ap-fw-update-btn",
                            UiIcon::Download,
                            l.tr("Update Firmware", "Обновить прошивку"),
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
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .gap_4()
                    .child(kv_row(l.tr("Network Name", "Имя сети"), ap_ssid.clone(), pal))
                    .child(kv_row(l.tr("WPA2 Password", "Пароль WPA2"), ap_pass.clone(), pal)),
            )
            .when(ap_status.active, |el| {
                el.child(
                    div()
                        .w_full()
                        .min_w(px(0.0))
                        .pt_3()
                        .border_t_1()
                        .border_color(pal.border_subtle)
                        .flex()
                        .items_start()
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
                                        .child(l.tr(
                                            "1. Scan to Join Wi-Fi",
                                            "1. Подключитесь к Wi-Fi",
                                        )),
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
                                        .child(l.tr(
                                            "2. Scan to Open Button",
                                            "2. Откройте кнопку",
                                        )),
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
            .child(l.tr(
                "No smartphone buttons connected yet.",
                "Пока не подключено ни одного смартфона.",
            ))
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
                    l.tr("Wi-Fi", "Wi-Fi")
                } else {
                    l.tr("Receiver AP", "AP приемника")
                };
                let (dot, st_txt) = if !dev.online {
                    (pal.dot_amber, l.tr("Reconnecting", "Переподключение"))
                } else if dev.status == BoxStatus::Locked {
                    (pal.dot_red, l.tr("Locked", "Заблокирована"))
                } else if dev.status == BoxStatus::Pressed {
                    (pal.dot_blue, l.tr("Pressed", "Нажата"))
                } else {
                    (pal.dot_green, l.tr("Ready", "Готова"))
                };
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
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
                                    .child(match l.lang() {
                                        Language::En => format!("Box {box_id}"),
                                        Language::Ru => format!("Кнопка {box_id}"),
                                    }),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(
                                        dev.name
                                            .clone()
                                            .unwrap_or_else(|| l.tr("Unnamed", "Без имени").into()),
                                    ),
                            )
                            .child(status_pill(pal.dot_blue, src_label, pal))
                            .child(status_pill(dot, st_txt, pal)),
                    )
                    .child(hairline_button_icon(
                        format!("kick-phone-{box_id}"),
                        UiIcon::Unplug,
                        l.tr("Disconnect", "Отключить"),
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
        l.tr("Connected Phone Buttons", "Подключённые смартфоны"),
        Some(
            l.tr(
                "Smartphones currently occupying slots in the 1..=10 button registry.",
                "Смартфоны, занимающие слоты в реестре кнопок 1..=10.",
            )
            .into(),
        ),
        pal,
        phones_body,
    );

    div()
        .id("phones-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .min_h(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .child(
            div()
                .w_full()
                .flex()
                .flex_col()
                .gap_4()
                .child(lan_card)
                .child(ap_card)
                .child(connected_card),
        )
        .into_any_element()
}
