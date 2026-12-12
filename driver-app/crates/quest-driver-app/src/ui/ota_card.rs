use std::sync::Arc;

use gpui::{AnyElement, Context, PathPromptOptions, SharedString, div, prelude::*, px};
use quest_driver_core::ota::{is_newer_fw, OtaBoxOutcome, OtaBoxPhase};
use quest_driver_protocol::{StateSnapshot, TransportState};

use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, primary_button, section_card, status_pill,
};
use crate::ui::DriverAppView;

pub fn render_ota_card(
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

    let release_summary = if let Some((name, bytes)) = &ota.local_bin {
        format!(
            "Local firmware selected: {} ({} KB)",
            name,
            bytes.len() / 1024
        )
    } else if ota.checking {
        "Checking vlevshits/hello-party-quest releases on GitHub...".to_string()
    } else if let Some(rel) = &ota.latest_release {
        format!(
            "Latest GitHub release: v{} ({}, {} KB)",
            rel.version,
            rel.asset_name,
            rel.size_bytes / 1024
        )
    } else if let Some(err) = &ota.check_error {
        format!("GitHub check unavailable: {err}")
    } else {
        "No release checked yet. Check GitHub or select a local .bin firmware file.".to_string()
    };

    let any_ota_running = ota.running || ota.receiver_running;
    let has_firmware = ota.local_bin.is_some() || ota.latest_release.is_some();
    let has_receiver_fw = ota.local_receiver_bin.is_some() || ota.latest_receiver_release.is_some();
    let latest_ver = ota.latest_release.as_ref().map(|r| (r.major, r.minor));

    // Prune selections that no longer exist unless OTA is currently running
    if !any_ota_running {
        view.ota_selected_boxes
            .retain(|id| snap.devices.iter().any(|d| d.box_id == *id));
    }

    let selected_ids: Vec<u8> = view.ota_selected_boxes.iter().copied().collect();
    let controller_blocks = snap.controller.is_some() && !view.ota_confirm_takeover;
    let can_start = !snap.test_mode
        && !snap.devices.is_empty()
        && !any_ota_running
        && !selected_ids.is_empty()
        && has_firmware
        && !controller_blocks;
    let can_start_receiver = !snap.test_mode
        && snap.transport.state == TransportState::Connected
        && !any_ota_running
        && has_receiver_fw
        && !controller_blocks;

    let hub_status_pill = if let Some(phase) = &ota.receiver_phase {
        let (dot, txt) = match phase {
            OtaBoxPhase::EnteringOta => (pal.dot_blue, "Entering update mode".to_string()),
            OtaBoxPhase::JoiningWifi { ssid } => (pal.dot_blue, format!("Joining {ssid}")),
            OtaBoxPhase::AwaitingManualWifi { ssid } => {
                (pal.dot_amber, format!("Waiting for Wi-Fi: {ssid}"))
            }
            OtaBoxPhase::Uploading { percent } => (pal.dot_blue, format!("Uploading {percent}%")),
            OtaBoxPhase::VerifyingReboot => (pal.dot_blue, "Verifying reboot".to_string()),
        };
        status_pill(dot, txt, pal)
    } else if let Some(outcome) = &ota.receiver_outcome {
        match outcome {
            OtaBoxOutcome::Updated { fw_version } => status_pill(
                pal.dot_green,
                format!("Updated ({})", fw_version.as_deref().unwrap_or("verified")),
                pal,
            ),
            OtaBoxOutcome::Failed { error } => {
                status_pill(pal.dot_red, format!("Failed: {error}"), pal)
            }
            OtaBoxOutcome::Skipped => status_pill(pal.dot_neutral, "Cancelled", pal),
        }
    } else if snap.transport.state == TransportState::Disconnected {
        status_pill(pal.dot_neutral, "Disconnected", pal)
    } else if let Some(cur) = snap.transport.hub_fw_version.as_deref() {
        let hub_newer = ota
            .latest_receiver_release
            .as_ref()
            .is_some_and(|r| is_newer_fw(Some(cur), (r.major, r.minor)));
        if hub_newer {
            status_pill(pal.dot_blue, format!("v{cur} -> Update available"), pal)
        } else {
            status_pill(pal.dot_green, format!("Current: v{cur}"), pal)
        }
    } else {
        status_pill(
            pal.dot_amber,
            "Legacy (USB flash once for wireless OTA)",
            pal,
        )
    };

    let hub_release_summary = if let Some((name, bytes)) = &ota.local_receiver_bin {
        format!("Local Hub firmware: {name} ({} KB)", bytes.len() / 1024)
    } else if let Some(rel) = &ota.latest_receiver_release {
        format!(
            "Latest Receiver Hub release: v{} ({}, {} KB)",
            rel.version,
            rel.asset_name,
            rel.size_bytes / 1024
        )
    } else {
        "Check GitHub or browse a Receiver Hub .bin file.".to_string()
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
                        .child("Receiver Hub Firmware"),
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
                    .child(format!(
                        "Connect your computer's Wi-Fi to '{ssid}' (open network). Upload starts once 192.168.4.1 responds."
                    )),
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
                            "Browse Hub .bin",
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
                                                match v.runtime.load_local_receiver_firmware(path) {
                                                    Ok(name) => {
                                                        v.set_toast(
                                                            format!("Loaded Hub firmware: {name}"),
                                                            cx,
                                                        );
                                                    }
                                                    Err(err) => {
                                                        v.set_toast(
                                                            format!("Invalid Hub firmware: {err}"),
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
                        .when(ota.local_receiver_bin.is_some(), |el| {
                            el.child(hairline_button(
                                "ota-clear-hub-local",
                                "Use GitHub Release",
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
                                "Cancel",
                                pal,
                                false,
                                false,
                                cx.listener(|v, _, _, cx| {
                                    v.runtime.cancel_ota();
                                    cx.notify();
                                }),
                            ))
                        })
                        .child(primary_button(
                            "ota-start-hub",
                            if ota.receiver_running {
                                "Updating Hub..."
                            } else {
                                "Update Receiver Hub"
                            },
                            pal,
                            !can_start_receiver,
                            cx.listener(|v, _, _, cx| {
                                let force = v.ota_confirm_takeover;
                                v.ota_confirm_takeover = false;
                                match v.runtime.start_receiver_ota(force) {
                                    Ok(()) => v.set_toast("Started Receiver Hub OTA update", cx),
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
                        .child(release_summary),
                )
                .when(ota.local_bin.is_some(), |el| {
                    el.child(
                        div()
                            .text_xs()
                            .text_color(pal.text_secondary)
                            .child("Using validated local binary override."),
                    )
                }),
        )
        .child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .child(hairline_button(
                    "ota-check-gh",
                    if ota.checking {
                        "Checking..."
                    } else {
                        "Check for Updates"
                    },
                    pal,
                    false,
                    ota.checking || any_ota_running,
                    cx.listener(|v, _, _, cx| {
                        v.runtime.check_github_updates();
                        cx.notify();
                    }),
                ))
                .child(hairline_button(
                    "ota-browse-bin",
                    "Browse Local .bin",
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
                                        match v.runtime.load_local_firmware(path) {
                                            Ok(name) => {
                                                v.set_toast(format!("Loaded firmware: {name}"), cx);
                                            }
                                            Err(err) => {
                                                v.set_toast(format!("Invalid firmware: {err}"), cx);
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
                        "Use GitHub Release",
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
            .child("Firmware updates are disabled while Virtual Test Mode is active. Connect a real Receiver Hub to update hardware boxes.")
            .into_any_element()
    } else if snap.devices.is_empty() {
        div()
            .p_3()
            .rounded_lg()
            .bg(pal.surface_inset)
            .border_1()
            .border_color(pal.border_subtle)
            .text_xs()
            .text_color(pal.text_secondary)
            .child("No paired hardware boxes detected yet.")
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .children(snap.devices.iter().map(|dev| {
                let id = dev.box_id;
                let checked = view.ota_selected_boxes.contains(&id);
                let fw = dev
                    .fw_version
                    .as_deref()
                    .map(|v| format!("v{v}"))
                    .unwrap_or_else(|| "Legacy".to_string());
                let newer = latest_ver.is_some_and(|lv| is_newer_fw(dev.fw_version.as_deref(), lv));

                let status_pill_el = if let Some(phase) = ota.phase_by_box.get(&id) {
                    let (dot, txt) = match phase {
                        OtaBoxPhase::EnteringOta => (pal.dot_blue, "Entering update mode".to_string()),
                        OtaBoxPhase::JoiningWifi { ssid } => (pal.dot_blue, format!("Joining {ssid}")),
                        OtaBoxPhase::AwaitingManualWifi { ssid } => {
                            (pal.dot_amber, format!("Waiting for Wi-Fi: {ssid}"))
                        }
                        OtaBoxPhase::Uploading { percent } => {
                            (pal.dot_blue, format!("Uploading {percent}%"))
                        }
                        OtaBoxPhase::VerifyingReboot => (pal.dot_blue, "Verifying reboot".to_string()),
                    };
                    status_pill(dot, txt, pal)
                } else if let Some(res) = ota.result_by_box.get(&id) {
                    match res {
                        OtaBoxOutcome::Updated { fw_version } => status_pill(
                            pal.dot_green,
                            format!(
                                "Updated ({})",
                                fw_version.as_deref().unwrap_or("verified")
                            ),
                            pal,
                        ),
                        OtaBoxOutcome::Failed { error } => {
                            status_pill(pal.dot_red, format!("Failed: {error}"), pal)
                        }
                        OtaBoxOutcome::Skipped => status_pill(pal.dot_neutral, "Skipped", pal),
                    }
                } else if !dev.online {
                    status_pill(pal.dot_amber, format!("{fw} · Connection Lost"), pal)
                } else if newer {
                    status_pill(pal.dot_blue, format!("{fw} -> Update available"), pal)
                } else {
                    status_pill(pal.dot_neutral, format!("{fw} (up to date)"), pal)
                };

                div()
                    .id(SharedString::from(format!("ota-box-row-{id}")))
                    .flex()
                    .items_center()
                    .justify_between()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(if checked { pal.accent } else { pal.border_subtle })
                    .cursor_pointer()
                    .when(!any_ota_running, |el| {
                        el.on_click(cx.listener(move |v, _, _, cx| {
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
                                    .bg(if checked { pal.accent } else { pal.card })
                                    .border_1()
                                    .border_color(if checked { pal.accent } else { pal.border }),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::SEMIBOLD)
                                    .text_color(pal.text_primary)
                                    .child(match &dev.name {
                                        Some(custom) => format!("{custom} (Box {id})"),
                                        None => format!("Box {id}"),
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

    section_card(
        "Firmware Updates",
        Some("Sequential one-by-one updates over each box's temporary setup network, restoring your Wi-Fi afterward.".into()),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(release_bar)
            .child(receiver_section)
            .child(
                div()
                    .w_full()
                    .pt_2()
                    .border_t_1()
                    .border_color(pal.border_subtle)
                    .text_xs()
                    .font_weight(gpui::FontWeight::SEMIBOLD)
                    .text_color(pal.text_primary)
                    .child("Button Boxes"),
            )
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
                                .child(format!(
                                    "'{}' currently holds hardware control. Release control before rebooting boxes into update mode.",
                                    ctrl.client_name
                                )),
                        )
                        .child(hairline_button(
                            "ota-confirm-lease",
                            if view.ota_confirm_takeover {
                                "Takeover Confirmed"
                            } else {
                                "Confirm Release & Update"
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
                                .child(format!("Manual Wi-Fi step for Box {box_id}")),
                        )
                        .child(
                            div()
                                .text_xs()
                                .text_color(pal.text_secondary)
                                .child(format!(
                                    "Connect your computer's Wi-Fi to '{ssid}' (open network). The firmware upload starts automatically once 192.168.4.1 responds."
                                )),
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
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .when(!snap.devices.is_empty() && !snap.test_mode, |el| {
                                let all_ids: Vec<u8> = snap.devices.iter().map(|d| d.box_id).collect();
                                el.child(hairline_button(
                                    "ota-select-all",
                                    "Select All",
                                    pal,
                                    false,
                                    any_ota_running,
                                    cx.listener(move |v, _, _, cx| {
                                        for id in &all_ids {
                                            v.ota_selected_boxes.insert(*id);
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
                                    "Cancel Queue",
                                    pal,
                                    false,
                                    false,
                                    cx.listener(|v, _, _, cx| {
                                        v.runtime.cancel_ota();
                                        cx.notify();
                                    }),
                                ))
                            })
                            .child(primary_button(
                                "ota-start",
                                if ota.running {
                                    "Updating..."
                                } else {
                                    "Update Selected Boxes"
                                },
                                pal,
                                !can_start,
                                cx.listener(move |v, _, _, cx| {
                                    let ids: Vec<u8> =
                                        v.ota_selected_boxes.iter().copied().collect();
                                    let force = v.ota_confirm_takeover;
                                    v.ota_confirm_takeover = false;
                                    match v.runtime.start_bulk_ota(ids, force) {
                                        Ok(()) => v.set_toast("Started sequential firmware queue", cx),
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
