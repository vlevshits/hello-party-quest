use gpui::{AnyElement, Context, div, prelude::*, px};
use quest_driver_protocol::{ClientCommand, DeviceState};

use crate::i18n::{L10n, Language};
use crate::theme::Palette;
use crate::ui::components::{
    hairline_button, hairline_button_icon, primary_button_icon, section_card, status_pill,
    toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

fn lock_mask_summary(mask: u8) -> String {
    let nums: Vec<String> = (0u8..8)
        .filter(|ch| (mask & (1u8 << ch)) != 0)
        .map(|ch| format!("{}", ch + 1))
        .collect();
    if nums.is_empty() {
        "—".to_string()
    } else {
        nums.join(", ")
    }
}


pub fn render_quest_box_rfid_tab(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = dev.box_id;
    let qb = dev.quest_box.clone().unwrap_or_default();
    let auto_unlock = qb.rfid_auto_unlock;
    let form_mask = view.qbox_rfid_lock_mask;
    let confirm_reset = view.qbox_confirm_reset_cards;

    let scanned_norm = qb
        .last_rfid
        .as_ref()
        .map(|s| s.uid.replace(' ', "").to_ascii_uppercase());
    let matched_card = scanned_norm.as_ref().and_then(|norm| {
        qb.cards
            .iter()
            .find(|c| c.uid.replace(' ', "").to_ascii_uppercase() == *norm)
            .cloned()
    });

    let reader_card = section_card(
        l.tr("PN532 RFID / NFC Reader", "Считыватель RFID / NFC (PN532)"),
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
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(gpui::FontWeight::MEDIUM)
                                    .text_color(pal.text_primary)
                                    .child(l.tr("Auto-Unlock on Authorized Scan", "Автооткрытие при чтении карты")),
                            )
                            .child(toggle_switch(
                                "qbox-rfid-auto-toggle",
                                auto_unlock,
                                pal,
                                cx.listener(move |v, _, _, _| {
                                    v.runtime.send_operator_command(
                                        ClientCommand::QuestBoxRfidSetAutoUnlock {
                                            box_id,
                                            enabled: !auto_unlock,
                                        },
                                    );
                                }),
                            )),
                    )
                    .when(test_mode, |el| {
                        el.child(
                            div()
                                .flex()
                                .items_center()
                                .gap_1p5()
                                .child(hairline_button(
                                    "qbox-rfid-sim-valid",
                                    l.tr("Scan Valid RFID", "Тест: валидная"),
                                    pal,
                                    false,
                                    false,
                                    cx.listener(move |v, _, _, _| {
                                        v.runtime.send_operator_command(
                                            ClientCommand::EmulateQuestBoxRfid {
                                                box_id,
                                                uid: "04 A1 B2 C3".to_string(),
                                                label: Some("Master Key".to_string()),
                                                authorized: Some(true),
                                                lock_mask: Some(0x01),
                                            },
                                        );
                                    }),
                                ))
                                .child(hairline_button(
                                    "qbox-rfid-sim-bad",
                                    l.tr("Scan Unknown RFID", "Тест: чужая"),
                                    pal,
                                    false,
                                    false,
                                    cx.listener(move |v, _, _, _| {
                                        v.runtime.send_operator_command(
                                            ClientCommand::EmulateQuestBoxRfid {
                                                box_id,
                                                uid: "DE AD 00 01".to_string(),
                                                label: Some("Unknown".to_string()),
                                                authorized: Some(false),
                                                lock_mask: Some(0x00),
                                            },
                                        );
                                    }),
                                )),
                        )
                    }),
            )
            .child(match &qb.last_rfid {
                None => div()
                    .p_3()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .text_xs()
                    .text_color(pal.text_muted)
                    .child(l.tr(
                        "Tap an RFID/NFC card on QuestBox to capture its UID automatically.",
                        "Приложите RFID/NFC-карту к QuestBox, чтобы считать её UID.",
                    ))
                    .into_any_element(),
                Some(scan) => {
                    let scan_uid = scan.uid.clone();
                    let edit_target = matched_card.clone();
                    div()
                        .p_3()
                        .rounded_lg()
                        .bg(pal.surface_inset)
                        .border_1()
                        .border_color(if scan.authorized {
                            pal.dot_green
                        } else {
                            pal.dot_red
                        })
                        .flex()
                        .flex_wrap()
                        .items_center()
                        .justify_between()
                        .gap_2()
                        .child(
                            div()
                                .flex()
                                .flex_col()
                                .gap_0p5()
                                .child(status_pill(
                                    if scan.authorized {
                                        pal.dot_green
                                    } else {
                                        pal.dot_red
                                    },
                                    if scan.authorized {
                                        l.tr("ACCESS GRANTED", "ДОСТУП РАЗРЕШЁН")
                                    } else {
                                        l.tr("ACCESS DENIED", "ДОСТУП ЗАПРЕЩЁН")
                                    },
                                    pal,
                                ))
                                .child(
                                    div()
                                        .text_xs()
                                        .font_weight(gpui::FontWeight::SEMIBOLD)
                                        .text_color(pal.text_primary)
                                        .child(if scan.label.is_empty() {
                                            scan.uid.clone()
                                        } else {
                                            format!("{} [{}]", scan.label, scan.uid)
                                        }),
                                ),
                        )
                        .child(if let Some(card) = edit_target {
                            hairline_button(
                                "qbox-rfid-edit-scanned",
                                l.tr("Edit Locks", "Изменить замки"),
                                pal,
                                false,
                                false,
                                cx.listener(move |v, _, _, cx| {
                                    let c = card.clone();
                                    v.qbox_rfid_uid_input
                                        .update(cx, |i, cx| i.set_text(c.uid, cx));
                                    v.qbox_rfid_label_input
                                        .update(cx, |i, cx| i.set_text(c.label, cx));
                                    v.qbox_rfid_lock_mask = c.lock_mask;
                                    cx.notify();
                                }),
                            )
                        } else {
                            primary_button_icon(
                                "qbox-rfid-reg-scanned",
                                UiIcon::Check,
                                l.tr("Register This Card", "Зарегистрировать карту"),
                                pal,
                                false,
                                cx.listener(move |v, _, _, cx| {
                                    let u = scan_uid.clone();
                                    v.qbox_rfid_uid_input.update(cx, |i, cx| i.set_text(u, cx));
                                    v.qbox_rfid_label_input
                                        .update(cx, |i, cx| i.set_text(String::new(), cx));
                                    v.qbox_rfid_lock_mask = 0x01;
                                    cx.notify();
                                }),
                            )
                        })
                        .into_any_element()
                }
            }),
    );

    let form_card = section_card(
        l.tr("Register / Edit Keycard", "Регистрация / изменение карты"),
        Some(
            l.tr(
                "Assign a 4-byte or 7-byte UID to one or more QuestBox lock channels (up to 15-char label).",
                "Привяжите 4- или 7-байтный UID к одному или нескольким замкам (метка до 15 символов).",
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
                    .flex()
                    .flex_wrap()
                    .gap_2()
                    .child(div().w(px(200.0)).child(view.qbox_rfid_uid_input.clone()))
                    .child(div().flex_1().min_w(px(180.0)).child(view.qbox_rfid_label_input.clone())),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_1p5()
                    .child(
                        div()
                            .text_xs()
                            .text_color(pal.text_secondary)
                            .child(l.tr("Locks:", "Замки:")),
                    )
                    .children((0u8..8).map(|ch| {
                        let bit = 1u8 << ch;
                        let active = (form_mask & bit) != 0;
                        hairline_button(
                            format!("qbox-form-lock-{ch}"),
                            format!("{}", ch + 1),
                            pal,
                            active,
                            false,
                            cx.listener(move |v, _, _, cx| {
                                v.qbox_rfid_lock_mask ^= bit;
                                cx.notify();
                            }),
                        )
                    }))
                    .child(hairline_button(
                        "qbox-form-lock-all",
                        l.tr("All", "Все"),
                        pal,
                        form_mask == 0xFF,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.qbox_rfid_lock_mask = 0xFF;
                            cx.notify();
                        }),
                    ))
                    .child(hairline_button(
                        "qbox-form-lock-clear",
                        l.tr("Clear", "Сброс"),
                        pal,
                        false,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.qbox_rfid_lock_mask = 0;
                            cx.notify();
                        }),
                    )),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(primary_button_icon(
                        "qbox-form-save",
                        UiIcon::Check,
                        l.tr("Save Keycard", "Сохранить карту"),
                        pal,
                        !dev.online,
                        cx.listener(move |v, _, _, cx| {
                            let uid = v.qbox_rfid_uid_input.read(cx).text();
                            let label = v.qbox_rfid_label_input.read(cx).text();
                            let mask = v.qbox_rfid_lock_mask;
                            if uid.trim().is_empty() {
                                v.set_toast(
                                    v.l10n().tr("Enter or scan a card UID first", "Введите или считайте UID карты"),
                                    cx,
                                );
                                return;
                            }
                            if mask == 0 {
                                v.set_toast(
                                    v.l10n().tr("Select at least one lock channel", "Выберите хотя бы один замок"),
                                    cx,
                                );
                                return;
                            }
                            v.runtime.send_operator_command(
                                ClientCommand::QuestBoxRfidUpsertCard {
                                    box_id,
                                    uid,
                                    label: if label.trim().is_empty() {
                                        "Keycard".to_string()
                                    } else {
                                        label
                                    },
                                    lock_mask: mask,
                                },
                            );
                            v.set_toast(
                                v.l10n().tr("Saved RFID keycard", "RFID-карта сохранена"),
                                cx,
                            );
                        }),
                    )),
            ),
    );

    let cards_card = section_card(
        l.tr("Configured Keycards & Locks", "Зарегистрированные карты и замки"),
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
                    .child(status_pill(
                        pal.dot_neutral,
                        match l.lang() {
                            Language::En => format!("{} cards", qb.cards.len()),
                            Language::Ru => format!("Карт: {}", qb.cards.len()),
                        },
                        pal,
                    ))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(hairline_button_icon(
                                "qbox-cards-refresh",
                                UiIcon::Refresh,
                                l.tr("Refresh", "Обновить"),
                                pal,
                                false,
                                !dev.online,
                                cx.listener(move |v, _, _, _| {
                                    v.runtime.send_operator_command(
                                        ClientCommand::QuestBoxRfidListCards { box_id },
                                    );
                                }),
                            ))
                            .child(if confirm_reset {
                                div()
                                    .flex()
                                    .items_center()
                                    .gap_1p5()
                                    .child(hairline_button(
                                        "qbox-cards-reset-cancel",
                                        l.tr("Cancel", "Отмена"),
                                        pal,
                                        false,
                                        false,
                                        cx.listener(|v, _, _, cx| {
                                            v.qbox_confirm_reset_cards = false;
                                            cx.notify();
                                        }),
                                    ))
                                    .child(primary_button_icon(
                                        "qbox-cards-reset-confirm",
                                        UiIcon::Restore,
                                        l.tr("Confirm Reset", "Подтвердить"),
                                        pal,
                                        false,
                                        cx.listener(move |v, _, _, cx| {
                                            v.runtime.send_operator_command(
                                                ClientCommand::QuestBoxRfidResetCards { box_id },
                                            );
                                            v.qbox_confirm_reset_cards = false;
                                            cx.notify();
                                        }),
                                    ))
                                    .into_any_element()
                            } else {
                                hairline_button_icon(
                                    "qbox-cards-reset",
                                    UiIcon::Restore,
                                    l.tr("Defaults", "По умолчанию"),
                                    pal,
                                    false,
                                    !dev.online,
                                    cx.listener(|v, _, _, cx| {
                                        v.qbox_confirm_reset_cards = true;
                                        cx.notify();
                                    }),
                                )
                            }),
                    ),
            )
            .child(if qb.cards.is_empty() {
                div()
                    .p_4()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .text_xs()
                    .text_color(pal.text_muted)
                    .child(l.tr(
                        "No keycards registered yet.",
                        "Нет зарегистрированных карт.",
                    ))
                    .into_any_element()
            } else {
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .children(qb.cards.iter().cloned().enumerate().map(|(idx, card)| {
                        let uid_del = card.uid.clone();
                        let mask_test = card.lock_mask;
                        let card_edit = card.clone();
                        div()
                            .px_3()
                            .py_2()
                            .rounded_lg()
                            .bg(pal.surface_inset)
                            .border_1()
                            .border_color(pal.border_subtle)
                            .flex()
                            .flex_wrap()
                            .items_center()
                            .justify_between()
                            .gap_2()
                            .child(
                                div()
                                    .flex()
                                    .flex_col()
                                    .gap_0p5()
                                    .child(
                                        div()
                                            .text_xs()
                                            .font_weight(gpui::FontWeight::SEMIBOLD)
                                            .text_color(pal.text_primary)
                                            .child(format!(
                                                "{} · {}",
                                                card.label,
                                                lock_mask_summary(card.lock_mask)
                                            )),
                                    )
                                    .child(
                                        div()
                                            .text_xs()
                                            .text_color(pal.text_muted)
                                            .child(card.uid),
                                    ),
                            )
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap_1p5()
                                    .child(hairline_button(
                                        format!("qbox-card-test-{idx}"),
                                        l.tr("Test", "Тест"),
                                        pal,
                                        false,
                                        !dev.online || mask_test == 0,
                                        cx.listener(move |v, _, _, _| {
                                            v.runtime.send_operator_command(
                                                ClientCommand::QuestBoxUnlockPulse {
                                                    box_id,
                                                    mask: mask_test,
                                                    duration_ms: Some(250),
                                                },
                                            );
                                        }),
                                    ))
                                    .child(hairline_button(
                                        format!("qbox-card-edit-{idx}"),
                                        l.tr("Edit", "Изм."),
                                        pal,
                                        false,
                                        false,
                                        cx.listener(move |v, _, _, cx| {
                                            let c = card_edit.clone();
                                            v.qbox_rfid_uid_input
                                                .update(cx, |i, cx| i.set_text(c.uid, cx));
                                            v.qbox_rfid_label_input
                                                .update(cx, |i, cx| i.set_text(c.label, cx));
                                            v.qbox_rfid_lock_mask = c.lock_mask;
                                            cx.notify();
                                        }),
                                    ))
                                    .child(hairline_button_icon(
                                        format!("qbox-card-del-{idx}"),
                                        UiIcon::Trash,
                                        l.tr("Delete", "Удалить"),
                                        pal,
                                        false,
                                        !dev.online,
                                        cx.listener(move |v, _, _, _| {
                                            v.runtime.send_operator_command(
                                                ClientCommand::QuestBoxRfidDeleteCard {
                                                    box_id,
                                                    uid: uid_del.clone(),
                                                },
                                            );
                                        }),
                                    )),
                            )
                    }))
                    .into_any_element()
            }),
    );

    div()
        .id("qbox-rfid-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(reader_card)
        .child(form_card)
        .child(cards_card)
        .into_any_element()
}
