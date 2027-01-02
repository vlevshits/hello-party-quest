use gpui::{AnyElement, Context, Rgba, SharedString, Window, div, prelude::*, px};
use quest_driver_core::ota::{is_newer_fw, ButtonBoxRelease};
use quest_driver_protocol::{
    BombGameState, ClientCommand, DeviceKind, DeviceSource, DeviceState,
};

use crate::i18n::{L10n, Language};
use crate::theme::Palette;
use crate::ui::components::{rgb_u8, status_pill};
use crate::ui::icons::{ui_icon, UiIcon};
use crate::ui::{DetailTab, DriverAppView, WorkspaceSection};

const MOTOR_BOTTOM_POS: i32 = 200;
const MOTOR_TOP_POS: i32 = 21_200;

pub fn format_mm_ss(total_sec: u16) -> String {
    format!("{:02}:{:02}", total_sec / 60, total_sec % 60)
}

pub struct BombDisplayColors {
    pub bg: Rgba,
    pub border: Rgba,
    pub digit: Rgba,
    pub track_bg: Rgba,
    pub subtext: Rgba,
    pub wire_real_ok: Rgba,
    pub wire_real_cut: Rgba,
    pub wire_fake_ok: Rgba,
    pub wire_fake_cut: Rgba,
}

pub fn bomb_display_colors(
    state: BombGameState,
    online: bool,
    pal: &Palette,
) -> BombDisplayColors {
    if pal.is_dark {
        let digit = if !online {
            rgb_u8(100, 116, 139, 1.0)
        } else {
            match state {
                BombGameState::Fail => rgb_u8(248, 113, 113, 1.0),
                BombGameState::Success => rgb_u8(74, 222, 128, 1.0),
                BombGameState::Running => rgb_u8(251, 191, 36, 1.0),
                BombGameState::Stopped => rgb_u8(96, 165, 250, 1.0),
                BombGameState::Start => rgb_u8(226, 232, 240, 1.0),
            }
        };
        BombDisplayColors {
            bg: rgb_u8(11, 15, 23, 1.0),
            border: rgb_u8(51, 65, 85, 0.75),
            digit,
            track_bg: rgb_u8(51, 65, 85, 0.6),
            subtext: rgb_u8(148, 163, 184, 1.0),
            wire_real_ok: rgb_u8(34, 197, 94, 1.0),
            wire_real_cut: rgb_u8(100, 116, 139, 1.0),
            wire_fake_ok: rgb_u8(245, 158, 11, 1.0),
            wire_fake_cut: rgb_u8(239, 68, 68, 1.0),
        }
    } else {
        let digit = if !online {
            pal.text_muted
        } else {
            match state {
                BombGameState::Fail => pal.dot_red,
                BombGameState::Success => pal.dot_green,
                BombGameState::Running => pal.dot_amber,
                BombGameState::Stopped => pal.dot_blue,
                BombGameState::Start => pal.text_primary,
            }
        };
        BombDisplayColors {
            bg: pal.surface_inset,
            border: pal.border_subtle,
            digit,
            track_bg: pal.border,
            subtext: pal.text_secondary,
            wire_real_ok: pal.dot_green,
            wire_real_cut: pal.dot_neutral,
            wire_fake_ok: pal.dot_amber,
            wire_fake_cut: pal.dot_red,
        }
    }
}

pub fn bomb_state_meta(state: BombGameState, pal: &Palette, lang: Language) -> (Rgba, &'static str) {
    let en = matches!(lang, Language::En);
    match state {
        BombGameState::Start => (pal.dot_neutral, if en { "Ready" } else { "Готова" }),
        BombGameState::Running => (pal.dot_amber, if en { "Armed" } else { "Таймер" }),
        BombGameState::Success => (pal.dot_green, if en { "Disarmed" } else { "Обезврежена" }),
        BombGameState::Fail => (pal.dot_red, if en { "Exploded" } else { "Взорвана" }),
        BombGameState::Stopped => (pal.dot_blue, if en { "Paused" } else { "Пауза" }),
    }
}

pub fn quest_box_state_meta(dev: &DeviceState, pal: &Palette, l: L10n) -> (Rgba, &'static str) {
    let qb = dev.quest_box.as_ref();
    if !dev.online {
        (pal.dot_amber, l.tr("Connection Lost", "Нет связи"))
    } else if qb.is_some_and(|q| q.motor_homing) {
        (pal.dot_blue, l.tr("Homing", "Калибровка"))
    } else if qb.is_some_and(|q| q.motor_moving) {
        (pal.dot_blue, l.tr("Moving", "Движение"))
    } else if qb.is_some_and(|q| q.sequence_running) {
        (pal.dot_amber, l.tr("Unlocking", "Открытие"))
    } else if qb.is_some_and(|q| q.locks_energized_mask != 0) {
        (pal.dot_amber, l.tr("Unlocked", "Открыт"))
    } else {
        (pal.dot_green, l.tr("Ready", "Готов"))
    }
}

fn compact_icon_btn(
    id: impl Into<SharedString>,
    icon: UiIcon,
    active_tint: Option<Rgba>,
    disabled: bool,
    pal: &Palette,
    on_click: impl Fn(&gpui::ClickEvent, &mut Window, &mut gpui::App) + 'static,
) -> AnyElement {
    let id_s: SharedString = id.into();
    let (bg_c, hover_c, border_c, icon_c) = if disabled {
        (pal.surface_inset, pal.surface_inset, pal.border_subtle, pal.text_muted)
    } else if let Some(tint) = active_tint {
        let bg = Rgba { r: tint.r, g: tint.g, b: tint.b, a: 0.18 };
        let hv = Rgba { r: tint.r, g: tint.g, b: tint.b, a: 0.28 };
        (bg, hv, tint, tint)
    } else {
        (pal.surface_inset, pal.card_hover, pal.border, pal.text_secondary)
    };

    let mut el = div()
        .id(id_s)
        .w(px(26.0))
        .h(px(26.0))
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .rounded_md()
        .bg(bg_c)
        .border_1()
        .border_color(border_c)
        .child(ui_icon(icon, 14.0, icon_c));

    if !disabled {
        el = el.cursor_pointer().hover(move |s| s.bg(hover_c)).on_click(on_click);
    }
    el.into_any_element()
}

type PropMenuActionFn =
    Box<dyn Fn(&mut DriverAppView, &mut Window, &mut Context<DriverAppView>) + 'static>;

fn render_prop_overflow_menu(
    box_id: u8,
    kind: DeviceKind,
    test_mode: bool,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let item_btn = |id: String,
                    icon: UiIcon,
                    label: &'static str,
                    disabled: bool,
                    danger: bool,
                    on_click: PropMenuActionFn| {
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
            .flex()
            .items_center()
            .gap_2()
            .px_2p5()
            .py_1p5()
            .rounded_md()
            .text_xs()
            .text_color(text_c)
            .child(ui_icon(icon, 14.0, text_c))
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
            format!("pm-rename-{box_id}"),
            UiIcon::Settings,
            l.tr("Rename", "Переименовать"),
            false,
            false,
            Box::new(move |v, _, cx| v.open_box_detail(box_id, DetailTab::Device, cx)),
        ))
        .child(item_btn(
            format!("pm-id-{box_id}"),
            UiIcon::Identify,
            l.tr("Identify", "Найти устройство"),
            false,
            false,
            Box::new(move |v, _, _| {
                v.runtime
                    .send_operator_command(ClientCommand::IdentifyDevice { box_id });
            }),
        ))
        .when(kind == DeviceKind::QuestBox, |el| {
            el.child(item_btn(
                format!("pm-rfid-{box_id}"),
                UiIcon::Wifi,
                l.tr("RFID Cards", "RFID-карты"),
                false,
                false,
                Box::new(move |v, _, cx| v.open_box_detail(box_id, DetailTab::Rfid, cx)),
            ))
        })
        .child(item_btn(
            format!("pm-ota-{box_id}"),
            UiIcon::Download,
            l.tr("Update Firmware", "Обновить прошивку"),
            test_mode,
            false,
            Box::new(move |v, _, cx| {
                v.ota_selected_boxes.insert(box_id);
                v.open_workspace(WorkspaceSection::Connection, cx);
            }),
        ))
        .child(item_btn(
            format!("pm-forget-{box_id}"),
            UiIcon::Trash,
            l.tr("Forget Device", "Забыть устройство"),
            false,
            true,
            Box::new(move |v, _, _| {
                v.runtime
                    .send_operator_command(ClientCommand::UnpairDevice { box_id });
                v.runtime
                    .send_operator_command(ClientCommand::Unregister { box_id });
                v.runtime.rename_box(box_id, None);
            }),
        ))
        .into_any_element()
}

struct PropCardShellParams<'a> {
    card_id: String,
    menu_btn_id: String,
    dot: Rgba,
    state_label: &'static str,
    fw_label: String,
    has_update: bool,
    display_name: String,
    subtitle: String,
    hero: AnyElement,
    quick_btn: AnyElement,
    dev: &'a DeviceState,
    test_mode: bool,
}

fn render_prop_card_shell(
    view: &mut DriverAppView,
    p: PropCardShellParams<'_>,
    pal: &Palette,
    l: L10n,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let box_id = p.dev.box_id;
    let menu_open = view.open_menu_box_id == Some(box_id);
    let hover_bg = pal.card_hover;

    div()
        .id(SharedString::from(p.card_id))
        .relative()
        .w(px(244.0))
        .p_4()
        .rounded_xl()
        .bg(pal.card)
        .border_1()
        .border_color(if p.dev.online { pal.border } else { pal.border_subtle })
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
                .gap_2()
                .child(status_pill(p.dot, p.state_label, pal))
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_1p5()
                        .when(p.has_update, |el| {
                            el.child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(pal.accent))
                        })
                        .child(div().text_xs().text_color(pal.text_muted).child(p.fw_label)),
                ),
        )
        .child(div().py_2().child(p.hero))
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
                                .text_color(if p.dev.online {
                                    pal.text_primary
                                } else {
                                    pal.text_secondary
                                })
                                .child(p.display_name),
                        )
                        .when(p.dev.name.is_some() || p.has_update, |el| {
                            el.child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap_1p5()
                                    .when(p.dev.name.is_some(), |row| {
                                        row.child(
                                            div()
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.text_muted)
                                                .child(p.subtitle),
                                        )
                                    })
                                    .when(p.has_update, |row| {
                                        row.child(
                                            div()
                                                .flex_none()
                                                .text_xs()
                                                .text_color(pal.accent)
                                                .child(l.tr("Update", "Обновление")),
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
                        .child(p.quick_btn)
                        .child(
                            div()
                                .id(SharedString::from(p.menu_btn_id))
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
        .when(menu_open, |el| {
            el.child(render_prop_overflow_menu(
                box_id,
                p.dev.kind,
                p.test_mode,
                pal,
                l,
                cx,
            ))
        })
        .into_any_element()
}

pub fn render_toy_bomb_card(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    latest_bomb: Option<&ButtonBoxRelease>,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let box_id = dev.box_id;
    let bomb = dev.bomb.clone().unwrap_or_default();
    let (dot, state_label) = if !dev.online {
        (pal.dot_amber, l.tr("Connection Lost", "Нет связи"))
    } else {
        bomb_state_meta(bomb.state, pal, l.lang())
    };
    let has_update = !test_mode
        && dev.source == DeviceSource::Physical
        && dev.online
        && latest_bomb
            .is_some_and(|rel| is_newer_fw(dev.fw_version.as_deref(), (rel.major, rel.minor)));
    let fw_label = dev
        .fw_version
        .as_deref()
        .map(|v| format!("v{v}"))
        .unwrap_or_else(|| "v2.0".to_string());
    let is_running = bomb.state == BombGameState::Running;
    let subtitle = match l.lang() {
        Language::En => format!("ToyBomb {box_id}"),
        Language::Ru => format!("Бомба {box_id}"),
    };
    let display_name = dev.name.clone().unwrap_or_else(|| subtitle.clone());
    let progress = if bomb.duration_sec > 0 {
        (bomb.remaining_sec as f32 / bomb.duration_sec as f32).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let dc = bomb_display_colors(bomb.state, dev.online, pal);
    let wire_dot = |color: Rgba, label: &'static str| {
        div()
            .flex()
            .items_center()
            .gap_1()
            .child(div().w(px(6.0)).h(px(6.0)).rounded_full().bg(color))
            .child(div().text_xs().text_color(dc.subtext).child(label))
    };

    let hero = div()
        .w_full()
        .h(px(120.0))
        .px_4()
        .rounded_xl()
        .bg(dc.bg)
        .border_1()
        .border_color(dc.border)
        .flex()
        .flex_col()
        .items_center()
        .justify_center()
        .gap_2p5()
        .child(
            div()
                .text_3xl()
                .font_weight(gpui::FontWeight::BOLD)
                .text_color(dc.digit)
                .child(format_mm_ss(bomb.remaining_sec)),
        )
        .child(
            div()
                .w_full()
                .h(px(4.0))
                .rounded_full()
                .bg(dc.track_bg)
                .child(
                    div()
                        .h_full()
                        .w(gpui::relative(progress))
                        .rounded_full()
                        .bg(dc.digit),
                ),
        )
        .child(
            div()
                .flex()
                .items_center()
                .gap_3()
                .child(wire_dot(
                    if bomb.wire_real_intact {
                        dc.wire_real_ok
                    } else {
                        dc.wire_real_cut
                    },
                    l.tr("Main", "Осн."),
                ))
                .child(wire_dot(
                    if bomb.wire_fake_intact {
                        dc.wire_fake_ok
                    } else {
                        dc.wire_fake_cut
                    },
                    l.tr("Trap", "Лов."),
                )),
        )
        .into_any_element();

    let quick_btn = compact_icon_btn(
        format!("bomb-start-{box_id}"),
        if is_running { UiIcon::Pause } else { UiIcon::Play },
        is_running.then_some(pal.dot_amber),
        !dev.online,
        pal,
        cx.listener(move |v, _, _, cx| {
            cx.stop_propagation();
            v.open_menu_box_id = None;
            let cmd = if is_running {
                ClientCommand::BombStop { box_id }
            } else {
                ClientCommand::BombStart { box_id }
            };
            v.runtime.send_operator_command(cmd);
            cx.notify();
        }),
    );

    render_prop_card_shell(
        view,
        PropCardShellParams {
            card_id: format!("bomb-card-{box_id}"),
            menu_btn_id: format!("bomb-menu-btn-{box_id}"),
            dot,
            state_label,
            fw_label,
            has_update,
            display_name,
            subtitle,
            hero,
            quick_btn,
            dev,
            test_mode,
        },
        pal,
        l,
        cx,
    )
}

pub fn render_quest_box_card(
    view: &mut DriverAppView,
    dev: &DeviceState,
    test_mode: bool,
    latest_qbox: Option<&ButtonBoxRelease>,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let box_id = dev.box_id;
    let qb = dev.quest_box.clone().unwrap_or_default();
    let (dot, state_label) = quest_box_state_meta(dev, pal, l);
    let has_update = !test_mode
        && dev.source == DeviceSource::Physical
        && dev.online
        && latest_qbox
            .is_some_and(|rel| is_newer_fw(dev.fw_version.as_deref(), (rel.major, rel.minor)));
    let fw_label = dev
        .fw_version
        .as_deref()
        .map(|v| format!("v{v}"))
        .unwrap_or_else(|| "v2.0".to_string());
    let subtitle = match l.lang() {
        Language::En => format!("QuestBox {box_id}"),
        Language::Ru => format!("Квест-бокс {box_id}"),
    };
    let display_name = dev.name.clone().unwrap_or_else(|| subtitle.clone());
    let lift_pct = ((qb.motor_pos - MOTOR_BOTTOM_POS) as f32
        / (MOTOR_TOP_POS - MOTOR_BOTTOM_POS) as f32)
        .clamp(0.0, 1.0);
    let rfid_summary = if let Some(scan) = &qb.last_rfid {
        if scan.authorized {
            format!("RFID {}", scan.uid)
        } else {
            format!("✗ {}", scan.uid)
        }
    } else {
        match l.lang() {
            Language::En => format!("{} RFID cards", qb.card_count),
            Language::Ru => format!("RFID карт: {}", qb.card_count),
        }
    };

    let hero = div()
        .w_full()
        .h(px(120.0))
        .p_3()
        .rounded_xl()
        .bg(pal.surface_inset)
        .border_1()
        .border_color(pal.border_subtle)
        .flex()
        .flex_col()
        .justify_between()
        .child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .flex()
                        .items_center()
                        .justify_between()
                        .text_xs()
                        .text_color(pal.text_muted)
                        .child(l.tr("Locks", "Замки"))
                        .child(format!("{}/8", qb.locks_energized_mask.count_ones())),
                )
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_1()
                        .children((0u8..8).map(|ch| {
                            let mask = 1u8 << ch;
                            let on = (qb.locks_energized_mask & mask) != 0;
                            let cool = (qb.locks_cooldown_mask & mask) != 0;
                            div()
                                .flex_1()
                                .h(px(12.0))
                                .rounded_sm()
                                .bg(if on {
                                    pal.dot_green
                                } else if cool {
                                    pal.dot_amber
                                } else {
                                    pal.card
                                })
                                .border_1()
                                .border_color(if on { pal.dot_green } else { pal.border })
                        })),
                ),
        )
        .child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .flex()
                        .items_center()
                        .justify_between()
                        .text_xs()
                        .text_color(pal.text_muted)
                        .child(l.tr("Lift", "Лифт"))
                        .child(format!(
                            "{}{}",
                            qb.motor_pos,
                            if qb.motor_calibrated { " ✓" } else { "" }
                        )),
                )
                .child(
                    div()
                        .w_full()
                        .h(px(5.0))
                        .rounded_full()
                        .bg(pal.card)
                        .child(
                            div()
                                .h_full()
                                .w(gpui::relative(lift_pct))
                                .rounded_full()
                                .bg(pal.accent),
                        ),
                ),
        )
        .child(
            div()
                .flex()
                .items_center()
                .gap_1p5()
                .text_xs()
                .text_color(pal.text_secondary)
                .child(ui_icon(UiIcon::Wifi, 12.0, pal.text_muted))
                .child(
                    div()
                        .flex_1()
                        .min_w(px(0.0))
                        .overflow_hidden()
                        .whitespace_nowrap()
                        .child(rfid_summary),
                ),
        )
        .into_any_element();

    let quick_btn = compact_icon_btn(
        format!("qbox-lock-all-{box_id}"),
        UiIcon::Lock,
        None,
        !dev.online,
        pal,
        cx.listener(move |v, _, _, cx| {
            cx.stop_propagation();
            v.open_menu_box_id = None;
            v.runtime
                .send_operator_command(ClientCommand::QuestBoxLockAll { box_id });
            cx.notify();
        }),
    );

    render_prop_card_shell(
        view,
        PropCardShellParams {
            card_id: format!("qbox-card-{box_id}"),
            menu_btn_id: format!("qbox-menu-btn-{box_id}"),
            dot,
            state_label,
            fw_label,
            has_update,
            display_name,
            subtitle,
            hero,
            quick_btn,
            dev,
            test_mode,
        },
        pal,
        l,
        cx,
    )
}
