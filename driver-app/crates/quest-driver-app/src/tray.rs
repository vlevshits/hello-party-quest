use quest_driver_protocol::{StateSnapshot, TransportState};
use tray_icon::menu::{Menu, MenuEvent, MenuId, MenuItem, PredefinedMenuItem};
use tray_icon::{Icon, TrayIcon, TrayIconBuilder};

use crate::i18n::{L10n, Language};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrayAction {
    ToggleWindow,
    ToggleMiniWidget,
    RestoreStandby,
    ToggleTestMode,
    Quit,
}

/// Manages the native OS menu bar / system tray icon and 6-item status menu.
pub struct TrayController {
    tray_icon: TrayIcon,
    status_item: MenuItem,
    toggle_window_item: MenuItem,
    toggle_mini_widget_item: MenuItem,
    restore_standby_item: MenuItem,
    toggle_test_mode_item: MenuItem,
    quit_item: MenuItem,
    toggle_window_id: MenuId,
    toggle_mini_widget_id: MenuId,
    restore_standby_id: MenuId,
    toggle_test_mode_id: MenuId,
    quit_id: MenuId,
    last_status_label: String,
    last_lang: Language,
}

impl TrayController {
    pub fn new(initial: &StateSnapshot, lang: Language) -> Result<Self, String> {
        let menu = Menu::new();
        let l = L10n(lang);
        let label = format_status_label(initial, l);

        let status_item = MenuItem::new(&label, false, None);
        let toggle_window_item =
            MenuItem::new(l.tr("Show / Hide Window", "Показать / скрыть окно"), true, None);
        let toggle_mini_widget_item =
            MenuItem::new(l.tr("Mini Widget", "Мини-виджет"), true, None);
        let restore_standby_item =
            MenuItem::new(l.tr("Restore Standby", "Сброс в ожидание"), true, None);
        let toggle_test_mode_item =
            MenuItem::new(l.tr("Toggle Test Mode", "Тестовый режим"), true, None);
        let quit_item =
            MenuItem::new(l.tr("Quit Quest Hub Driver", "Выйти из Quest Hub Driver"), true, None);

        let toggle_window_id = toggle_window_item.id().clone();
        let toggle_mini_widget_id = toggle_mini_widget_item.id().clone();
        let restore_standby_id = restore_standby_item.id().clone();
        let toggle_test_mode_id = toggle_test_mode_item.id().clone();
        let quit_id = quit_item.id().clone();

        menu.append(&status_item).map_err(|e| e.to_string())?;
        menu.append(&PredefinedMenuItem::separator())
            .map_err(|e| e.to_string())?;
        menu.append(&toggle_window_item)
            .map_err(|e| e.to_string())?;
        menu.append(&toggle_mini_widget_item)
            .map_err(|e| e.to_string())?;
        menu.append(&restore_standby_item)
            .map_err(|e| e.to_string())?;
        menu.append(&toggle_test_mode_item)
            .map_err(|e| e.to_string())?;
        menu.append(&PredefinedMenuItem::separator())
            .map_err(|e| e.to_string())?;
        menu.append(&quit_item).map_err(|e| e.to_string())?;

        let icon = build_ring_icon()?;
        let builder = TrayIconBuilder::new()
            .with_menu(Box::new(menu))
            .with_tooltip(&label);

        #[cfg(target_os = "macos")]
        let builder = builder.with_icon_templated(icon);

        #[cfg(not(target_os = "macos"))]
        let builder = builder.with_icon(icon);

        let tray_icon = builder.build().map_err(|e| e.to_string())?;

        Ok(Self {
            tray_icon,
            status_item,
            toggle_window_item,
            toggle_mini_widget_item,
            restore_standby_item,
            toggle_test_mode_item,
            quit_item,
            toggle_window_id,
            toggle_mini_widget_id,
            restore_standby_id,
            toggle_test_mode_id,
            quit_id,
            last_status_label: label,
            last_lang: lang,
        })
    }

    pub fn update_status(&mut self, snap: &StateSnapshot, lang: Language) {
        let l = L10n(lang);
        if lang != self.last_lang {
            self.toggle_window_item
                .set_text(l.tr("Show / Hide Window", "Показать / скрыть окно"));
            self.toggle_mini_widget_item
                .set_text(l.tr("Mini Widget", "Мини-виджет"));
            self.restore_standby_item
                .set_text(l.tr("Restore Standby", "Сброс в ожидание"));
            self.toggle_test_mode_item
                .set_text(l.tr("Toggle Test Mode", "Тестовый режим"));
            self.quit_item
                .set_text(l.tr("Quit Quest Hub Driver", "Выйти из Quest Hub Driver"));
            self.last_lang = lang;
        }
        let next = format_status_label(snap, l);
        if next != self.last_status_label {
            self.status_item.set_text(&next);
            let _ = self.tray_icon.set_tooltip(Some(&next));
            self.last_status_label = next;
        }
    }

    pub fn poll_action(&self) -> Option<TrayAction> {
        let ev = MenuEvent::receiver().try_recv().ok()?;
        if ev.id == self.toggle_window_id {
            Some(TrayAction::ToggleWindow)
        } else if ev.id == self.toggle_mini_widget_id {
            Some(TrayAction::ToggleMiniWidget)
        } else if ev.id == self.restore_standby_id {
            Some(TrayAction::RestoreStandby)
        } else if ev.id == self.toggle_test_mode_id {
            Some(TrayAction::ToggleTestMode)
        } else if ev.id == self.quit_id {
            Some(TrayAction::Quit)
        } else {
            None
        }
    }
}

fn format_status_label(snap: &StateSnapshot, l: L10n) -> String {
    let base = match snap.transport.state {
        TransportState::Connected => {
            let total = snap.devices.len();
            let online = snap.devices.iter().filter(|d| d.online).count();
            match l.lang() {
                Language::En => {
                    if online < total {
                        format!("Status: Connected ({online}/{total} online)")
                    } else {
                        format!("Status: Connected ({total} boxes)")
                    }
                }
                Language::Ru => {
                    if online < total {
                        format!("Статус: Подключено ({online}/{total} в сети)")
                    } else {
                        format!("Статус: Подключено ({})", l.plural_boxes(total))
                    }
                }
            }
        }
        TransportState::TestMode => match l.lang() {
            Language::En => format!("Status: Test Mode ({} boxes)", snap.devices.len()),
            Language::Ru => format!(
                "Статус: Тестовый режим ({})",
                l.plural_boxes(snap.devices.len())
            ),
        },
        TransportState::Reconnecting => match l.lang() {
            Language::En => {
                format!("Status: Reconnecting (#{})", snap.transport.reconnect_attempt)
            }
            Language::Ru => format!(
                "Статус: Переподключение (#{})",
                snap.transport.reconnect_attempt
            ),
        },
        TransportState::Connecting => l
            .tr("Status: Connecting", "Статус: Подключение")
            .to_string(),
        TransportState::Disconnected => l
            .tr("Status: Disconnected", "Статус: Отключено")
            .to_string(),
    };
    if let Some(ctrl) = &snap.controller {
        match l.lang() {
            Language::En => format!("{base} · Controller: {}", ctrl.client_name),
            Language::Ru => format!("{base} · Контроллер: {}", ctrl.client_name),
        }
    } else {
        base
    }
}

fn build_ring_icon() -> Result<Icon, String> {
    // 36x36 px renders at 18x18 pt on 2x Retina macOS menu bars (HIG template size)
    let size = 36u32;
    let mut rgba = vec![0u8; (size * size * 4) as usize];
    let center = (size as f32 - 1.0) * 0.5;

    for y in 0..size {
        for x in 0..size {
            let dx = x as f32 - center;
            let dy = y as f32 - center;
            let dist = (dx * dx + dy * dy).sqrt();
            // Outer LED ring + inner dome dot
            let alpha = if (10.6..=14.8).contains(&dist) {
                let edge = (1.0 - ((dist - 12.7).abs() / 2.1)).clamp(0.0, 1.0);
                (edge * 255.0) as u8
            } else if dist <= 5.0 {
                let edge = (1.0 - ((dist - 3.8).max(0.0) / 1.2)).clamp(0.0, 1.0);
                (edge * 235.0) as u8
            } else {
                0
            };

            if alpha > 0 {
                let idx = ((y * size + x) * 4) as usize;
                #[cfg(target_os = "macos")]
                {
                    rgba[idx] = 0;
                    rgba[idx + 1] = 0;
                    rgba[idx + 2] = 0;
                    rgba[idx + 3] = alpha;
                }
                #[cfg(not(target_os = "macos"))]
                {
                    rgba[idx] = 37;
                    rgba[idx + 1] = 99;
                    rgba[idx + 2] = 235;
                    rgba[idx + 3] = alpha;
                }
            }
        }
    }

    Icon::from_rgba(rgba, size, size).map_err(|e| e.to_string())
}
