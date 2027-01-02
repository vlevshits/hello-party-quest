use std::sync::Arc;

use gpui::{AnyElement, Context, PathPromptOptions, SharedString, div, prelude::*, px};
use quest_driver_core::ota::{
    device_has_available_update, receiver_has_available_update, OtaBoxOutcome, OtaBoxPhase,
};
use quest_driver_protocol::{
    ClientCommand, DeviceKind, DeviceSource, DeviceState, StateSnapshot, TransportState,
};

use crate::i18n::Language;
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, primary_button_icon, section_card, status_pill,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

pub fn render_firmware_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let ota_card = render_ota_card(view, snap, pal, cx);
    div()
        .id("firmware-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(ota_card)
        .into_any_element()
}

pub fn render_ota_card(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let ota = view
        .runtime
        .ota_state
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();

    let catalog = ota.catalog();
    let release_summary = if ota.checking {
        l.tr(
            "Checking vlevshits/hello-party-quest releases on GitHub...",
            "Проверка релизов vlevshits/hello-party-quest на GitHub...",
        )
        .to_string()
    } else if let Some(err) = &ota.check_error {
        match l.lang() {
            Language::En => format!("GitHub check unavailable: {err}"),
            Language::Ru => format!("Проверка GitHub недоступна: {err}"),
        }
    } else {
        let mut parts = Vec::new();
        if let Some(rx) = &ota.latest_receiver_release {
            parts.push(match l.lang() {
                Language::En => format!("Hub v{}", rx.version),
                Language::Ru => format!("Приемник v{}", rx.version),
            });
        }
        if let Some(bx) = &ota.latest_release {
            parts.push(match l.lang() {
                Language::En => format!("Box v{}", bx.version),
                Language::Ru => format!("Кнопка v{}", bx.version),
            });
        }
        if let Some(tb) = &ota.latest_toy_bomb_release {
            parts.push(format!("ToyBomb v{}", tb.version));
        }
        if let Some(qb) = &ota.latest_quest_box_release {
            parts.push(format!("QuestBox v{}", qb.version));
        }
        if parts.is_empty() {
            l.tr(
                "No release checked yet. Check GitHub or browse a local .bin firmware file.",
                "Релизы ещё не проверялись. Проверьте GitHub или выберите локальный файл .bin.",
            )
            .to_string()
        } else {
            match l.lang() {
                Language::En => format!("GitHub releases synced · {}", parts.join(" · ")),
                Language::Ru => format!("Релизы GitHub загружены · {}", parts.join(" · ")),
            }
        }
    };

    let any_ota_running = ota.running || ota.receiver_running;
    let is_connected = snap.transport.state == TransportState::Connected;
    let has_receiver_fw = ota.local_receiver_bin.is_some() || ota.latest_receiver_release.is_some();

    let physical_devices: Vec<&DeviceState> = snap
        .devices
        .iter()
        .filter(|d| d.source == DeviceSource::Physical)
        .collect();

    // Prune offline, non-physical, or removed selections unless OTA is currently running
    if !any_ota_running {
        view.ota_selected_boxes.retain(|id| {
            physical_devices
                .iter()
                .any(|d| d.box_id == *id && d.online)
        });
    }

    let selected_ids: Vec<u8> = view.ota_selected_boxes.iter().copied().collect();
    let selected_all_have_fw = !selected_ids.is_empty()
        && selected_ids.iter().all(|id| {
            physical_devices
                .iter()
                .find(|d| d.box_id == *id)
                .is_some_and(|d| ota.has_firmware_for(d.kind))
        });
    let controller_blocks = snap.controller.is_some() && !view.ota_confirm_takeover;
    let can_start = !snap.test_mode
        && is_connected
        && !physical_devices.is_empty()
        && !any_ota_running
        && selected_all_have_fw
        && !controller_blocks;
    let can_start_receiver = !snap.test_mode
        && is_connected
        && snap.transport.hub_fw_version.is_some()
        && !any_ota_running
        && has_receiver_fw
        && !controller_blocks;

    let hub_newer =
        receiver_has_available_update(&snap.transport, ota.latest_receiver_release.as_ref());
    let show_receiver_outcome = ota
        .receiver_outcome
        .as_ref()
        .filter(|out| !(hub_newer && matches!(out, OtaBoxOutcome::Updated { .. })));

    let hub_status_pill = if let Some(phase) = &ota.receiver_phase {
        let (dot, txt) = match phase {
            OtaBoxPhase::EnteringOta => (
                pal.dot_blue,
                l.tr("Entering update mode", "Вход в режим обновления")
                    .to_string(),
            ),
            OtaBoxPhase::JoiningWifi { ssid } => (
                pal.dot_blue,
                match l.lang() {
                    Language::En => format!("Joining {ssid}"),
                    Language::Ru => format!("Подключение к {ssid}"),
                },
            ),
            OtaBoxPhase::AwaitingManualWifi { ssid } => (
                pal.dot_amber,
                match l.lang() {
                    Language::En => format!("Waiting for Wi-Fi: {ssid}"),
                    Language::Ru => format!("Ожидание Wi-Fi: {ssid}"),
                },
            ),
            OtaBoxPhase::Uploading { percent } => (
                pal.dot_blue,
                match l.lang() {
                    Language::En => format!("Uploading {percent}%"),
                    Language::Ru => format!("Загрузка {percent}%"),
                },
            ),
            OtaBoxPhase::VerifyingReboot => (
                pal.dot_blue,
                l.tr("Verifying reboot", "Проверка перезагрузки")
                    .to_string(),
            ),
        };
        status_pill(dot, txt, pal)
    } else if let Some(outcome) = show_receiver_outcome {
        match outcome {
            OtaBoxOutcome::Updated { fw_version } => status_pill(
                pal.dot_green,
                match l.lang() {
                    Language::En => {
                        format!("Updated ({})", fw_version.as_deref().unwrap_or("verified"))
                    }
                    Language::Ru => {
                        format!("Обновлено ({})", fw_version.as_deref().unwrap_or("ок"))
                    }
                },
                pal,
            ),
            OtaBoxOutcome::Failed { error } => status_pill(
                pal.dot_red,
                match l.lang() {
                    Language::En => format!("Failed: {error}"),
                    Language::Ru => format!("Ошибка: {error}"),
                },
                pal,
            ),
            OtaBoxOutcome::Skipped => {
                status_pill(pal.dot_neutral, l.tr("Cancelled", "Отменено"), pal)
            }
        }
    } else if snap.transport.state == TransportState::Disconnected {
        status_pill(pal.dot_neutral, l.tr("Disconnected", "Отключено"), pal)
    } else if let Some(cur) = snap.transport.hub_fw_version.as_deref() {
        if hub_newer {
            status_pill(
                pal.dot_blue,
                match l.lang() {
                    Language::En => format!("v{cur} -> Update available"),
                    Language::Ru => format!("v{cur} -> Есть обновление"),
                },
                pal,
            )
        } else if ota.latest_receiver_release.is_some() {
            status_pill(
                pal.dot_green,
                match l.lang() {
                    Language::En => format!("v{cur} · Up to date"),
                    Language::Ru => format!("v{cur} · Актуально"),
                },
                pal,
            )
        } else {
            status_pill(pal.dot_neutral, format!("v{cur}"), pal)
        }
    } else {
        status_pill(
            pal.dot_amber,
            l.tr(
                "Legacy (USB flash once for wireless OTA)",
                "Устаревшая (прошейте по USB)",
            ),
            pal,
        )
    };

    let hub_release_summary = if let Some((name, bytes)) = &ota.local_receiver_bin {
        match l.lang() {
            Language::En => format!("Local Hub firmware: {name} ({} KB)", bytes.len() / 1024),
            Language::Ru => format!("Локальный файл приемника: {name} ({} КБ)", bytes.len() / 1024),
        }
    } else if let Some(rel) = &ota.latest_receiver_release {
        match l.lang() {
            Language::En => format!(
                "Latest Receiver Hub release: v{} ({}, {} KB)",
                rel.version,
                rel.asset_name,
                rel.size_bytes / 1024
            ),
            Language::Ru => format!(
                "Последний релиз приемника: v{} ({}, {} КБ)",
                rel.version,
                rel.asset_name,
                rel.size_bytes / 1024
            ),
        }
    } else {
        l.tr(
            "Check GitHub or browse a Receiver Hub .bin file.",
            "Проверьте GitHub или выберите файл .bin для приемника.",
        )
        .to_string()
    };

    let hub_uploading_pct = if let Some(OtaBoxPhase::Uploading { percent }) = &ota.receiver_phase {
        Some(*percent)
    } else {
        None
    };

    let hub_manual_ssid =
        if let Some(OtaBoxPhase::AwaitingManualWifi { ssid }) = &ota.receiver_phase {
            Some(ssid.clone())
        } else {
            None
        };

    let receiver_section = div()
        .w_full()
        .min_w(px(0.0))
        .p_3()
        .rounded_lg()
        .bg(pal.surface_inset)
        .border_1()
        .border_color(pal.border_subtle)
        .flex()
        .flex_col()
        .gap_2p5()
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .flex()
                .flex_wrap()
                .items_center()
                .justify_between()
                .gap_2()
                .child(
                    div()
                        .text_xs()
                        .font_weight(gpui::FontWeight::SEMIBOLD)
                        .text_color(pal.text_primary)
                        .child(l.tr("Receiver Hub Firmware", "Прошивка приемника")),
                )
                .child(hub_status_pill),
        )
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
                .text_xs()
                .text_color(pal.text_secondary)
                .child(hub_release_summary),
        )
        .when_some(hub_manual_ssid, |el, ssid| {
            el.child(
                div()
                    .p_2p5()
                    .rounded_lg()
                    .bg(pal.card_hover)
                    .border_1()
                    .border_color(pal.accent)
                    .text_xs()
                    .text_color(pal.text_secondary)
                    .child(match l.lang() {
                        Language::En => format!(
                            "Connect your computer's Wi-Fi to '{ssid}' (open network). Upload starts once 192.168.4.1 responds."
                        ),
                        Language::Ru => format!(
                            "Подключите Wi-Fi компьютера к сети «{ssid}» (без пароля). Загрузка начнётся, когда ответит 192.168.4.1."
                        ),
                    }),
            )
        })
        .when_some(hub_uploading_pct, |el, pct| {
            el.child(
                div()
                    .w_full()
                    .h(px(6.0))
                    .rounded_full()
                    .bg(pal.card)
                    .child(
                        div()
                            .h_full()
                            .w(gpui::relative(pct as f32 / 100.0))
                            .rounded_full()
                            .bg(pal.accent),
                    ),
            )
        })
        .child(
            div()
                .w_full()
                .min_w(px(0.0))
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
                        .child(hairline_button(
                            "ota-browse-hub-bin",
                            l.tr("Browse Hub .bin", "Выбрать .bin приемника"),
                            pal,
                            false,
                            any_ota_running,
                            cx.listener(|_v, _, _, cx| {
                                let rx = cx.prompt_for_paths(PathPromptOptions {
                                    files: true,
                                    directories: false,
                                    multiple: false,
                                    prompt: Some("Select Receiver Hub Firmware (.bin)".into()),
                                });
                                cx.spawn(async move |this, cx| {
                                    if let Ok(Ok(Some(paths))) = rx.await {
                                        if let Some(path) = paths.into_iter().next() {
                                            let _ = this.update(cx, |v, cx| {
                                                let l = v.l10n();
                                                match v.runtime.load_local_receiver_firmware(path) {
                                                    Ok(name) => {
                                                        let msg = match l.lang() {
                                                            Language::En => format!("Loaded Hub firmware: {name}"),
                                                            Language::Ru => format!("Загружена прошивка приемника: {name}"),
                                                        };
                                                        v.set_toast(msg, cx);
                                                    }
                                                    Err(err) => {
                                                        let msg = match l.lang() {
                                                            Language::En => format!("Invalid Hub firmware: {err}"),
                                                            Language::Ru => format!("Неверная прошивка приемника: {err}"),
                                                        };
                                                        v.set_toast(msg, cx);
                                                    }
                                                }
                                                cx.notify();
                                            });
                                        }
                                    }
                                })
                                .detach();
                            }),
                        ))
                        .when(ota.local_receiver_bin.is_some(), |el| {
                            el.child(hairline_button(
                                "ota-clear-hub-local",
                                l.tr("Use GitHub Release", "Релиз с GitHub"),
                                pal,
                                false,
                                any_ota_running,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.clear_local_receiver_firmware();
                                    cx.notify();
                                }),
                            ))
                        }),
                )
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .when(ota.receiver_running, |el| {
                            el.child(hairline_button(
                                "ota-hub-cancel",
                                l.tr("Cancel", "Отмена"),
                                pal,
                                false,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.cancel_ota();
                                    cx.notify();
                                }),
                            ))
                        })
                        .child(primary_button_icon(
                            "ota-start-hub",
                            UiIcon::Download,
                            if ota.receiver_running {
                                l.tr("Updating Hub...", "Обновление...")
                            } else {
                                l.tr("Update Receiver Hub", "Обновить приемник")
                            },
                            pal,
                            !can_start_receiver,
                            cx.listener(|v, _, _, cx| {
                                let force = v.ota_confirm_takeover;
                                v.ota_confirm_takeover = false;
                                match v.runtime.start_receiver_ota(force) {
                                    Ok(()) => {
                                        let msg = v.l10n().tr(
                                            "Started Receiver Hub OTA update",
                                            "Запущено OTA-обновление приемника",
                                        );
                                        v.set_toast(msg, cx);
                                    }
                                    Err(e) => v.set_toast(e, cx),
                                }
                                cx.notify();
                            }),
                        )),
                ),
        );

    let release_bar = div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .flex_wrap()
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
                .child(release_summary),
        )
        .child(hairline_button_icon(
            "ota-check-gh",
            UiIcon::Refresh,
            if ota.checking {
                l.tr("Checking...", "Проверка...")
            } else {
                l.tr("Check for Updates", "Проверить обновления")
            },
            pal,
            false,
            ota.checking || any_ota_running,
            cx.listener(move |v, _, _, cx| {
                v.runtime.check_github_updates();
                if is_connected {
                    v.runtime.send_operator_command(ClientCommand::ListDevices);
                }
                cx.notify();
            }),
        ));

    let box_release_summary = if let Some((name, bytes)) = &ota.local_bin {
        match l.lang() {
            Language::En => format!("Local Button Box firmware: {name} ({} KB)", bytes.len() / 1024),
            Language::Ru => format!("Локальный файл кнопки: {name} ({} КБ)", bytes.len() / 1024),
        }
    } else if let Some(rel) = &ota.latest_release {
        match l.lang() {
            Language::En => format!(
                "Latest Button Box release: v{} ({}, {} KB)",
                rel.version,
                rel.asset_name,
                rel.size_bytes / 1024
            ),
            Language::Ru => format!(
                "Последний релиз кнопки: v{} ({}, {} КБ)",
                rel.version,
                rel.asset_name,
                rel.size_bytes / 1024
            ),
        }
    } else {
        l.tr(
            "Check GitHub or browse a Button Box .bin file.",
            "Проверьте GitHub или выберите файл .bin для кнопки.",
        )
        .to_string()
    };

    let box_release_controls = div()
        .w_full()
        .min_w(px(0.0))
        .flex()
        .flex_wrap()
        .items_center()
        .justify_between()
        .gap_2()
        .child(
            div()
                .flex_1()
                .min_w(px(0.0))
                .text_xs()
                .text_color(pal.text_secondary)
                .child(box_release_summary),
        )
        .child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .child(hairline_button(
                    "ota-browse-bin",
                    l.tr("Browse Box .bin", "Выбрать .bin кнопки"),
                    pal,
                    false,
                    any_ota_running,
                    cx.listener(|_v, _, _, cx| {
                        let rx = cx.prompt_for_paths(PathPromptOptions {
                            files: true,
                            directories: false,
                            multiple: false,
                            prompt: Some("Select Button Box Firmware (.bin)".into()),
                        });
                        cx.spawn(async move |this, cx| {
                            if let Ok(Ok(Some(paths))) = rx.await {
                                if let Some(path) = paths.into_iter().next() {
                                    let _ = this.update(cx, |v, cx| {
                                        let l = v.l10n();
                                        match v.runtime.load_local_firmware(path) {
                                            Ok(name) => {
                                                let msg = match l.lang() {
                                                    Language::En => format!("Loaded firmware: {name}"),
                                                    Language::Ru => format!("Загружена прошивка: {name}"),
                                                };
                                                v.set_toast(msg, cx);
                                            }
                                            Err(err) => {
                                                let msg = match l.lang() {
                                                    Language::En => format!("Invalid firmware: {err}"),
                                                    Language::Ru => format!("Неверная прошивка: {err}"),
                                                };
                                                v.set_toast(msg, cx);
                                            }
                                        }
                                        cx.notify();
                                    });
                                }
                            }
                        })
                        .detach();
                    }),
                ))
                .when(ota.local_bin.is_some(), |el| {
                    el.child(hairline_button(
                        "ota-clear-local",
                        l.tr("Use GitHub Release", "Релиз с GitHub"),
                        pal,
                        false,
                        any_ota_running,
                        cx.listener(|v, _, _, cx| {
                            v.runtime.clear_local_firmware();
                            cx.notify();
                        }),
                    ))
                }),
        );

    let show_toy_bomb_fw = ota.local_toy_bomb_bin.is_some()
        || ota.latest_toy_bomb_release.is_some()
        || physical_devices.iter().any(|d| d.kind == DeviceKind::ToyBomb);
    let show_quest_box_fw = ota.local_quest_box_bin.is_some()
        || ota.latest_quest_box_release.is_some()
        || physical_devices.iter().any(|d| d.kind == DeviceKind::QuestBox);

    let prop_fw_row = |kind: DeviceKind,
                       local_bin: Option<&(String, Vec<u8>)>,
                       release: Option<&quest_driver_core::ota::ButtonBoxRelease>,
                       cx: &mut Context<DriverAppView>| {
        let label = kind.display_label();
        let slug = match kind {
            DeviceKind::ToyBomb => "toybomb",
            DeviceKind::QuestBox => "questbox",
            _ => "prop",
        };
        let summary = if let Some((name, bytes)) = local_bin {
            format!("Local {label} firmware: {name} ({} KB)", bytes.len() / 1024)
        } else if let Some(rel) = release {
            format!(
                "Latest {label} release: v{} ({}, {} KB)",
                rel.version,
                rel.asset_name,
                rel.size_bytes / 1024
            )
        } else {
            format!("Check GitHub or browse a {label} .bin file.")
        };
        let has_local = local_bin.is_some();
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .flex_wrap()
            .items_center()
            .justify_between()
            .gap_2()
            .child(
                div()
                    .flex_1()
                    .min_w(px(0.0))
                    .text_xs()
                    .text_color(pal.text_secondary)
                    .child(summary),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(hairline_button(
                        format!("ota-browse-{slug}-bin"),
                        format!("Browse {label} .bin"),
                        pal,
                        false,
                        any_ota_running,
                        cx.listener(move |_v, _, _, cx| {
                            let rx = cx.prompt_for_paths(PathPromptOptions {
                                files: true,
                                directories: false,
                                multiple: false,
                                prompt: Some(format!("Select {label} Firmware (.bin)").into()),
                            });
                            cx.spawn(async move |this, cx| {
                                if let Ok(Ok(Some(paths))) = rx.await {
                                    if let Some(path) = paths.into_iter().next() {
                                        let _ = this.update(cx, |v, cx| {
                                            match v.runtime.load_local_prop_firmware(kind, path) {
                                                Ok(name) => {
                                                    v.set_toast(
                                                        format!("Loaded {label} firmware: {name}"),
                                                        cx,
                                                    );
                                                }
                                                Err(err) => {
                                                    v.set_toast(
                                                        format!("Invalid {label} firmware: {err}"),
                                                        cx,
                                                    );
                                                }
                                            }
                                            cx.notify();
                                        });
                                    }
                                }
                            })
                            .detach();
                        }),
                    ))
                    .when(has_local, |el| {
                        el.child(hairline_button(
                            format!("ota-clear-{slug}-local"),
                            l.tr("Use GitHub Release", "Релиз с GitHub"),
                            pal,
                            false,
                            any_ota_running,
                            cx.listener(move |v, _, _, cx| {
                                v.runtime.clear_local_prop_firmware(kind);
                                cx.notify();
                            }),
                        ))
                    }),
            )
    };
    let toy_bomb_fw_controls = show_toy_bomb_fw.then(|| {
        prop_fw_row(
            DeviceKind::ToyBomb,
            ota.local_toy_bomb_bin.as_ref(),
            ota.latest_toy_bomb_release.as_ref(),
            cx,
        )
    });
    let quest_box_fw_controls = show_quest_box_fw.then(|| {
        prop_fw_row(
            DeviceKind::QuestBox,
            ota.local_quest_box_bin.as_ref(),
            ota.latest_quest_box_release.as_ref(),
            cx,
        )
    });

    let active_guided_ssid = ota.phase_by_box.iter().find_map(|(id, ph)| {
        if let OtaBoxPhase::AwaitingManualWifi { ssid } = ph {
            Some((*id, ssid.clone()))
        } else {
            None
        }
    });

    let queue_list: AnyElement = if snap.test_mode {
        div()
            .p_3()
            .rounded_lg()
            .bg(pal.surface_inset)
            .border_1()
            .border_color(pal.border_subtle)
            .text_xs()
            .text_color(pal.text_secondary)
            .child(l.tr(
                "Firmware updates are disabled while Virtual Test Mode is active. Connect a real Receiver Hub to update hardware boxes.",
                "Обновление прошивок отключено в тестовом режиме. Подключите настоящий приемник для обновления кнопок.",
            ))
            .into_any_element()
    } else if physical_devices.is_empty() {
        div()
            .p_3()
            .rounded_lg()
            .bg(pal.surface_inset)
            .border_1()
            .border_color(pal.border_subtle)
            .text_xs()
            .text_color(pal.text_secondary)
            .child(l.tr(
                "No paired hardware boxes detected yet.",
                "Привязанные физические кнопки пока не обнаружены.",
            ))
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .children(physical_devices.iter().copied().map(|dev| {
                let id = dev.box_id;
                let checked = view.ota_selected_boxes.contains(&id);
                let fw = dev
                    .fw_version
                    .as_deref()
                    .map(|v| format!("v{v}"))
                    .unwrap_or_else(|| l.tr("Legacy", "Устаревшая").to_string());
                let kind_rel = catalog.for_kind(dev.kind);
                let box_newer = device_has_available_update(dev, &catalog);
                let show_box_outcome = ota
                    .result_by_box
                    .get(&id)
                    .filter(|res| !(box_newer && matches!(res, OtaBoxOutcome::Updated { .. })));

                let status_pill_el = if let Some(phase) = ota.phase_by_box.get(&id) {
                    let (dot, txt) = match phase {
                        OtaBoxPhase::EnteringOta => (
                            pal.dot_blue,
                            l.tr("Entering update mode", "Вход в режим обновления")
                                .to_string(),
                        ),
                        OtaBoxPhase::JoiningWifi { ssid } => (
                            pal.dot_blue,
                            match l.lang() {
                                Language::En => format!("Joining {ssid}"),
                                Language::Ru => format!("Подключение к {ssid}"),
                            },
                        ),
                        OtaBoxPhase::AwaitingManualWifi { ssid } => (
                            pal.dot_amber,
                            match l.lang() {
                                Language::En => format!("Waiting for Wi-Fi: {ssid}"),
                                Language::Ru => format!("Ожидание Wi-Fi: {ssid}"),
                            },
                        ),
                        OtaBoxPhase::Uploading { percent } => (
                            pal.dot_blue,
                            match l.lang() {
                                Language::En => format!("Uploading {percent}%"),
                                Language::Ru => format!("Загрузка {percent}%"),
                            },
                        ),
                        OtaBoxPhase::VerifyingReboot => (
                            pal.dot_blue,
                            l.tr("Verifying reboot", "Проверка перезагрузки")
                                .to_string(),
                        ),
                    };
                    status_pill(dot, txt, pal)
                } else if let Some(res) = show_box_outcome {
                    match res {
                        OtaBoxOutcome::Updated { fw_version } => status_pill(
                            pal.dot_green,
                            match l.lang() {
                                Language::En => {
                                    format!("Updated ({})", fw_version.as_deref().unwrap_or("verified"))
                                }
                                Language::Ru => {
                                    format!("Обновлено ({})", fw_version.as_deref().unwrap_or("ок"))
                                }
                            },
                            pal,
                        ),
                        OtaBoxOutcome::Failed { error } => status_pill(
                            pal.dot_red,
                            match l.lang() {
                                Language::En => format!("Failed: {error}"),
                                Language::Ru => format!("Ошибка: {error}"),
                            },
                            pal,
                        ),
                        OtaBoxOutcome::Skipped => {
                            status_pill(pal.dot_neutral, l.tr("Skipped", "Пропущено"), pal)
                        }
                    }
                } else if !dev.online {
                    status_pill(
                        pal.dot_amber,
                        match l.lang() {
                            Language::En => format!("{fw} · Connection Lost"),
                            Language::Ru => format!("{fw} · Связь потеряна"),
                        },
                        pal,
                    )
                } else if box_newer && dev.fw_version.is_none() {
                    status_pill(
                        pal.dot_amber,
                        l.tr("Legacy / Unknown -> Update", "Устаревшая -> Обновить"),
                        pal,
                    )
                } else if box_newer {
                    status_pill(
                        pal.dot_blue,
                        match l.lang() {
                            Language::En => format!("{fw} -> Update available"),
                            Language::Ru => format!("{fw} -> Есть обновление"),
                        },
                        pal,
                    )
                } else if kind_rel.is_some() {
                    status_pill(
                        pal.dot_green,
                        match l.lang() {
                            Language::En => format!("{fw} · Up to date"),
                            Language::Ru => format!("{fw} · Актуально"),
                        },
                        pal,
                    )
                } else {
                    status_pill(pal.dot_neutral, fw, pal)
                };

                div()
                    .id(SharedString::from(format!("ota-box-row-{id}")))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(if checked { pal.accent } else { pal.border_subtle })
                    .when(!any_ota_running && dev.online, |el| {
                        el.cursor_pointer().on_click(cx.listener(move |v, _, _, cx| {
                            if v.ota_selected_boxes.contains(&id) {
                                v.ota_selected_boxes.remove(&id);
                            } else {
                                v.ota_selected_boxes.insert(id);
                            }
                            cx.notify();
                        }))
                    })
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2p5()
                            .child(
                                div()
                                    .w(px(14.0))
                                    .h(px(14.0))
                                    .rounded_sm()
                                    .bg(if checked {
                                        pal.accent
                                    } else if dev.online {
                                        pal.card
                                    } else {
                                        pal.surface_inset
                                    })
                                    .border_1()
                                    .border_color(if checked {
                                        pal.accent
                                    } else if dev.online {
                                        pal.border
                                    } else {
                                        pal.border_subtle
                                    }),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(if dev.online {
                                        pal.text_primary
                                    } else {
                                        pal.text_secondary
                                    })
                                    .child(match (&dev.name, dev.kind, l.lang()) {
                                        (Some(custom), DeviceKind::ButtonBox, Language::En) => {
                                            format!("{custom} (Box {id})")
                                        }
                                        (Some(custom), DeviceKind::ButtonBox, Language::Ru) => {
                                            format!("{custom} (Кнопка {id})")
                                        }
                                        (Some(custom), kind, _) => {
                                            format!("{custom} ({} {id})", kind.display_label())
                                        }
                                        (None, DeviceKind::ButtonBox, Language::En) => {
                                            format!("Box {id}")
                                        }
                                        (None, DeviceKind::ButtonBox, Language::Ru) => {
                                            format!("Кнопка {id}")
                                        }
                                        (None, kind, _) => {
                                            format!("{} {id}", kind.display_label())
                                        }
                                    }),
                            ),
                    )
                    .child(status_pill_el)
            }))
            .into_any_element()
    };

    // Active upload percentage bar
    let uploading_pct = ota.phase_by_box.values().find_map(|p| {
        if let OtaBoxPhase::Uploading { percent } = p {
            Some(*percent)
        } else {
            None
        }
    });

    let online_ids: Vec<u8> = physical_devices
        .iter()
        .filter(|d| d.online)
        .map(|d| d.box_id)
        .collect();
    let outdated_online_ids: Vec<u8> = physical_devices
        .iter()
        .filter(|d| device_has_available_update(d, &catalog))
        .map(|d| d.box_id)
        .collect();
    let any_local_override = ota.local_bin.is_some()
        || ota.local_toy_bomb_bin.is_some()
        || ota.local_quest_box_bin.is_some();
    let select_ids = if !any_local_override && !outdated_online_ids.is_empty() {
        outdated_online_ids
    } else {
        online_ids.clone()
    };
    let all_target_selected = !select_ids.is_empty()
        && select_ids
            .iter()
            .all(|id| view.ota_selected_boxes.contains(id));
    let select_label = if all_target_selected {
        l.tr("Clear Selection", "Снять выбор")
    } else if select_ids.len() < online_ids.len() {
        l.tr("Select Outdated", "Выбрать устаревшие")
    } else {
        l.tr("Select Online", "Выбрать в сети")
    };

    section_card(
        l.tr("Firmware Updates", "Обновление прошивок"),
        Some(
            l.tr(
                "Sequential one-by-one updates over each box's temporary setup network, restoring your Wi-Fi afterward.",
                "Поочерёдное обновление через временную Wi-Fi сеть устройства с возвратом к вашей сети после завершения.",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(release_bar)
            .when_some(snap.controller.as_ref(), |el, ctrl| {
                el.child(
                    div()
                        .w_full()
                        .min_w(px(0.0))
                        .flex()
                        .items_center()
                        .justify_between()
                        .gap_3()
                        .p_3()
                        .rounded_lg()
                        .bg(pal.surface_inset)
                        .border_1()
                        .border_color(pal.border)
                        .child(
                            div()
                                .flex_1()
                                .min_w(px(0.0))
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .child(match l.lang() {
                                    Language::En => format!(
                                        "'{}' currently holds hardware control. Confirm release before starting Receiver Hub or Button Box updates.",
                                        ctrl.client_name
                                    ),
                                    Language::Ru => format!(
                                        "«{}» сейчас удерживает управление оборудованием. Подтвердите освобождение перед обновлением.",
                                        ctrl.client_name
                                    ),
                                }),
                        )
                        .child(hairline_button_icon(
                            "ota-confirm-lease",
                            UiIcon::Check,
                            if view.ota_confirm_takeover {
                                l.tr("Takeover Confirmed", "Освобождение подтверждено")
                            } else {
                                l.tr("Confirm Release & Update", "Освободить и обновить")
                            },
                            pal,
                            view.ota_confirm_takeover,
                            false,
                            cx.listener(|v, _, _, cx| {
                                v.ota_confirm_takeover = !v.ota_confirm_takeover;
                                cx.notify();
                            }),
                        )),
                )
            })
            .child(receiver_section)
            .child(
                div()
                    .w_full()
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(pal.text_primary)
                            .child(l.tr("Paired Devices", "Подключённые устройства")),
                    )
                    .child(box_release_controls)
                    .when_some(toy_bomb_fw_controls, |el, row| el.child(row))
                    .when_some(quest_box_fw_controls, |el, row| el.child(row)),
            )
            .child(queue_list)
            .when_some(active_guided_ssid, |el, (box_id, ssid)| {
                el.child(
                    div()
                        .p_3()
                        .rounded_lg()
                        .bg(pal.card_hover)
                        .border_1()
                        .border_color(pal.accent)
                        .flex()
                        .flex_col()
                        .gap_1()
                        .child(
                            div()
                                .text_xs()
                                .font_weight(gpui::FontWeight::SEMIBOLD)
                                .text_color(pal.text_primary)
                                .child(match l.lang() {
                                    Language::En => format!("Manual Wi-Fi step for Box {box_id}"),
                                    Language::Ru => format!("Ручное подключение Wi-Fi для кнопки {box_id}"),
                                }),
                        )
                        .child(
                            div()
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .child(match l.lang() {
                                    Language::En => format!(
                                        "Connect your computer's Wi-Fi to '{ssid}' (open network). The firmware upload starts automatically once 192.168.4.1 responds."
                                    ),
                                    Language::Ru => format!(
                                        "Подключите Wi-Fi компьютера к сети «{ssid}» (без пароля). Загрузка начнётся автоматически, когда ответит 192.168.4.1."
                                    ),
                                }),
                        ),
                )
            })
            .when_some(uploading_pct, |el, pct| {
                el.child(
                    div()
                        .w_full()
                        .h(px(6.0))
                        .rounded_full()
                        .bg(pal.surface_inset)
                        .child(
                            div()
                                .h_full()
                                .w(gpui::relative(pct as f32 / 100.0))
                                .rounded_full()
                                .bg(pal.accent),
                        ),
                )
            })
            .when_some(ota.last_error, |el, err| {
                el.child(div().text_xs().text_color(pal.dot_red).child(err))
            })
            .child(
                div()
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
                            .when(!physical_devices.is_empty() && !snap.test_mode, |el| {
                                let disabled = select_ids.is_empty() || any_ota_running;
                                el.child(hairline_button(
                                    "ota-select-all",
                                    select_label,
                                    pal,
                                    false,
                                    disabled,
                                    cx.listener(move |v, _, _, cx| {
                                        if all_target_selected {
                                            for id in &select_ids {
                                                v.ota_selected_boxes.remove(id);
                                            }
                                        } else {
                                            for id in &select_ids {
                                                v.ota_selected_boxes.insert(*id);
                                            }
                                        }
                                        cx.notify();
                                    }),
                                ))
                            }),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .when(ota.running, |el| {
                                el.child(hairline_button(
                                    "ota-cancel",
                                    l.tr("Cancel Queue", "Отменить очередь"),
                                    pal,
                                    false,
                                    false,
                                    cx.listener(|v, _, _, cx| {
                                        v.runtime.cancel_ota();
                                        cx.notify();
                                    }),
                                ))
                            })
                            .child(primary_button_icon(
                                "ota-start",
                                UiIcon::Download,
                                if ota.running {
                                    l.tr("Updating...", "Обновление...")
                                } else {
                                    l.tr("Update Selected Devices", "Обновить выбранные")
                                },
                                pal,
                                !can_start,
                                cx.listener(move |v, _, _, cx| {
                                    let ids: Vec<u8> =
                                        v.ota_selected_boxes.iter().copied().collect();
                                    let force = v.ota_confirm_takeover;
                                    v.ota_confirm_takeover = false;
                                    match v.runtime.start_bulk_ota(ids, force) {
                                        Ok(()) => {
                                            let msg = v.l10n().tr(
                                                "Started sequential firmware queue",
                                                "Запущена очередь обновления прошивок",
                                            );
                                            v.set_toast(msg, cx);
                                        }
                                        Err(e) => v.set_toast(e, cx),
                                    }
                                    cx.notify();
                                }),
                            )),
                    ),
            ),
    )
}

#[allow(dead_code)]
fn _keep_arc_import(_: Arc<crate::runtime::DriverRuntime>) {}
