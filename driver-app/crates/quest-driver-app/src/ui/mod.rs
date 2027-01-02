pub mod api_view;
pub mod application_view;
pub mod box_detail_view;
pub mod components;
pub mod connection_view;
pub mod developer_view;
pub mod devices_view;
pub mod icons;
pub mod lighting_view;
pub mod mini_widget_view;
pub mod ota_card;
pub mod phones_view;
pub mod prop_cards;
pub mod qr;
pub mod quest_box_detail_view;
pub mod quest_box_rfid_view;
pub mod toy_bomb_detail_view;

use std::collections::BTreeSet;
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use gpui::{AnyElement, Context, Entity, Timer, Window, div, prelude::*, px};
use quest_driver_core::discover_lan_ipv4_addresses;
use quest_driver_core::net_info::LanAddress;
use quest_driver_core::transport::{BleDeviceInfo, SerialPortInfo};
use quest_driver_protocol::{
    CMD_MAX_PAYLOAD_BYTES, ClientCommand, DeviceKind, RgbColor, TransportState,
};

use crate::i18n::{L10n, Language};
use crate::runtime::DriverRuntime;
use crate::theme::{Palette, ThemeMode};
use crate::ui::api_view::render_api_section;
use crate::ui::application_view::render_application_section;
use crate::ui::box_detail_view::render_box_detail;
use crate::ui::components::{
    hairline_button_icon, locale_toggle_button, sidebar_nav_item_icon, status_pill,
    theme_toggle_button, toolbar_divider, InlineTextInput,
};
use crate::ui::connection_view::render_connection_section;
use crate::ui::developer_view::render_developer_section;
use crate::ui::devices_view::render_devices_home;
use crate::ui::icons::UiIcon;
use crate::ui::lighting_view::render_lighting_section;
use crate::ui::ota_card::render_firmware_section;
use crate::ui::phones_view::render_phones_section;
use crate::window_level::configure_window_appearance;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DetailTab {
    Overview,
    Rfid,
    Device,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WorkspaceSection {
    Connection,
    Firmware,
    Buttons,
    Phones,
    Api,
    Developer,
    Application,
}

impl WorkspaceSection {
    pub const fn key(self) -> &'static str {
        match self {
            Self::Connection => "connection",
            Self::Firmware => "firmware",
            Self::Buttons => "buttons",
            Self::Phones => "phones",
            Self::Api => "api",
            Self::Developer => "developer",
            Self::Application => "application",
        }
    }

    pub const fn icon(self) -> UiIcon {
        match self {
            Self::Connection => UiIcon::Plug,
            Self::Firmware => UiIcon::Download,
            Self::Buttons => UiIcon::Lighting,
            Self::Phones => UiIcon::Smartphone,
            Self::Api => UiIcon::Api,
            Self::Developer => UiIcon::Terminal,
            Self::Application => UiIcon::Settings,
        }
    }

    pub fn title(self, l: L10n) -> &'static str {
        match self {
            Self::Connection => l.tr("Connection & Hub", "Подключение и приемник"),
            Self::Firmware => l.tr("Firmware Updates", "Обновление прошивок"),
            Self::Buttons => l.tr("Buttons Control", "Управление кнопками"),
            Self::Phones => l.tr("Phone Buttons", "Смартфоны-кнопки"),
            Self::Api => l.tr("API & Clients", "API и клиенты"),
            Self::Developer => l.tr("Developer & MCP", "Разработчику и MCP"),
            Self::Application => l.tr("Application", "Приложение"),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Route {
    DevicesHome,
    BoxDetail { box_id: u8, tab: DetailTab },
    Workspace(WorkspaceSection),
}

type BlePendingSlot = Arc<Mutex<Option<Result<Vec<BleDeviceInfo>, String>>>>;

pub struct DriverAppView {
    pub runtime: Arc<DriverRuntime>,
    pub route: Route,
    pub tick: u64,
    pub toast: Option<String>,
    pub open_menu_box_id: Option<u8>,
    pub serial_ports: Vec<SerialPortInfo>,
    pub show_all_com_ports: bool,
    pub ble_devices: Vec<BleDeviceInfo>,
    pub ble_scanning: bool,
    pub ble_scan_error: Option<String>,
    ble_pending_result: BlePendingSlot,
    pub ota_selected_boxes: BTreeSet<u8>,
    pub ota_confirm_takeover: bool,
    pub confirm_forget_all: bool,
    pub show_heartbeats: bool,
    pub raw_cmd_input: Entity<InlineTextInput>,
    pub port_input: Entity<InlineTextInput>,
    pub rename_input: Entity<InlineTextInput>,
    pub bomb_time_input: Entity<InlineTextInput>,
    pub qbox_rfid_uid_input: Entity<InlineTextInput>,
    pub qbox_rfid_label_input: Entity<InlineTextInput>,
    pub qbox_rfid_lock_mask: u8,
    pub qbox_lock_pulse_ms: u16,
    pub qbox_motor_step_size: i32,
    pub qbox_confirm_reset_cards: bool,
    rename_box_id: Arc<Mutex<Option<u8>>>,
    pub active_palette_preset: Option<&'static str>,
    pub standby_solid_color: RgbColor,
    pub selected_multi_palette: &'static str,
    pub lan_addresses: Vec<LanAddress>,
    pub selected_lan_ip: Option<Ipv4Addr>,
    applied_theme_mode: Option<ThemeMode>,
}

impl DriverAppView {
    pub fn new(runtime: Arc<DriverRuntime>, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let cfg = runtime.config_snapshot();
        let initial_mode = ThemeMode::from_config_str(&cfg.theme);
        configure_window_appearance(window, initial_mode);
        cx.observe_window_appearance(window, |_, _, cx| {
            cx.notify();
        })
        .detach();
        let pal = Palette::resolve(initial_mode, window.appearance());
        let l = L10n(Language::from_config_str(&cfg.language));

        let rt_raw = Arc::clone(&runtime);
        let raw_cmd_input = cx.new(|cx| {
            let mut input = InlineTextInput::new(
                "",
                l.tr(
                    "Type Hub command (e.g. LIST_DEVICES or STAGE_READY:0,255,0)",
                    "Команда приемнику (например LIST_DEVICES или STAGE_READY:0,255,0)",
                ),
                pal,
                cx,
            );
            input.set_on_submit(move |line, _, _| {
                let trimmed = line.trim().to_string();
                if !trimmed.is_empty()
                    && trimmed.len() <= CMD_MAX_PAYLOAD_BYTES
                    && !trimmed.contains(['\r', '\n', '\0'])
                {
                    rt_raw.send_operator_command(ClientCommand::RawCommand { line: trimmed });
                }
            });
            input
        });

        let port_str = cfg.server_port.to_string();
        let port_input = cx.new(|cx| InlineTextInput::new(port_str, "4777", pal, cx));

        let rename_box_id: Arc<Mutex<Option<u8>>> = Arc::new(Mutex::new(None));
        let rt_rename = Arc::clone(&runtime);
        let rename_target = Arc::clone(&rename_box_id);
        let rename_input = cx.new(|cx| {
            let mut input = InlineTextInput::new(
                "",
                l.tr(
                    "e.g. Red Team, Host, Player 1",
                    "например Красные, Ведущий, Игрок 1",
                ),
                pal,
                cx,
            );
            input.set_on_submit(move |text, _, _| {
                if let Some(box_id) = *rename_target.lock().unwrap_or_else(|e| e.into_inner()) {
                    rt_rename.rename_box(box_id, Some(text));
                }
            });
            input
        });

        let bomb_time_input = cx.new(|cx| InlineTextInput::new("02:00", "MM:SS", pal, cx));
        let qbox_rfid_uid_input =
            cx.new(|cx| InlineTextInput::new("", "04 A1 B2 C3", pal, cx));
        let qbox_rfid_label_input = cx.new(|cx| {
            InlineTextInput::new(
                "",
                l.tr("Card label (max 15)", "Название карты"),
                pal,
                cx,
            )
        });

        let serial_ports = runtime.list_serial_ports_sync(false);
        let ble_pending_result: BlePendingSlot = Arc::new(Mutex::new(None));

        // Reactive UI refresh loop: drains DriverEngine events & ticks LED/OTA visuals (~12 fps when active).
        let mut events_rx = runtime.engine.subscribe_events();
        cx.spawn(async move |this, cx| loop {
            Timer::after(Duration::from_millis(80)).await;
            let mut saw_event = false;
            while events_rx.try_recv().is_ok() {
                saw_event = true;
            }
            let keep_going = this.update(cx, |view, cx| {
                // Drain async BLE scan completion
                if view.ble_scanning {
                    let done = view
                        .ble_pending_result
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .take();
                    if let Some(res) = done {
                        view.ble_scanning = false;
                        match res {
                            Ok(devs) => {
                                view.ble_devices = devs;
                                view.ble_scan_error = None;
                            }
                            Err(err) => {
                                view.ble_scan_error = Some(err);
                            }
                        }
                        saw_event = true;
                    }
                }

                let snap = view.runtime.engine.snapshot();
                let ota_running = view
                    .runtime
                    .ota_state
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .running;
                let has_devices = !snap.devices.is_empty();

                if has_devices || ota_running || saw_event {
                    view.tick = view.tick.wrapping_add(1);
                    cx.notify();
                }
            });

            if keep_going.is_err() {
                break;
            }
        })
        .detach();

        Self {
            runtime,
            route: Route::DevicesHome,
            tick: 0,
            toast: None,
            open_menu_box_id: None,
            serial_ports,
            show_all_com_ports: false,
            ble_devices: Vec::new(),
            ble_scanning: false,
            ble_scan_error: None,
            ble_pending_result,
            ota_selected_boxes: BTreeSet::new(),
            ota_confirm_takeover: false,
            confirm_forget_all: false,
            show_heartbeats: false,
            raw_cmd_input,
            port_input,
            rename_input,
            bomb_time_input,
            qbox_rfid_uid_input,
            qbox_rfid_label_input,
            qbox_rfid_lock_mask: 0x01,
            qbox_lock_pulse_ms: 500,
            qbox_motor_step_size: 500,
            qbox_confirm_reset_cards: false,
            rename_box_id,
            active_palette_preset: None,
            standby_solid_color: RgbColor::new(0, 128, 255),
            selected_multi_palette: "Classic",
            lan_addresses: Vec::new(),
            selected_lan_ip: None,
            applied_theme_mode: Some(initial_mode),
        }
    }

    pub fn open_workspace(&mut self, section: WorkspaceSection, cx: &mut Context<Self>) {
        self.confirm_forget_all = false;
        if section == WorkspaceSection::Connection {
            self.serial_ports = self.runtime.list_serial_ports_sync(self.show_all_com_ports);
        } else if section == WorkspaceSection::Phones {
            self.lan_addresses = discover_lan_ipv4_addresses();
            if self.selected_lan_ip.is_none() {
                self.selected_lan_ip = self.lan_addresses.first().map(|a| a.ip);
            }
        }
        self.route = Route::Workspace(section);
        cx.notify();
    }

    pub fn open_box_detail(&mut self, box_id: u8, tab: DetailTab, cx: &mut Context<Self>) {
        self.confirm_forget_all = false;
        self.qbox_confirm_reset_cards = false;
        *self.rename_box_id.lock().unwrap_or_else(|e| e.into_inner()) = Some(box_id);
        let existing = self
            .runtime
            .config_snapshot()
            .box_names
            .get(&box_id)
            .cloned()
            .unwrap_or_default();
        self.rename_input.update(cx, |input, cx| {
            input.set_text(existing, cx);
        });
        let snap = self.runtime.engine.snapshot();
        if let Some(dev) = snap.devices.iter().find(|d| d.box_id == box_id) {
            match dev.kind {
                DeviceKind::ToyBomb => {
                    let dur = dev.bomb.as_ref().map(|b| b.duration_sec).unwrap_or(120);
                    let txt = crate::ui::prop_cards::format_mm_ss(dur);
                    self.bomb_time_input.update(cx, |i, cx| i.set_text(txt, cx));
                    self.runtime
                        .send_operator_command(ClientCommand::BombGetStatus { box_id });
                }
                DeviceKind::QuestBox => {
                    self.runtime
                        .send_operator_command(ClientCommand::QuestBoxGetStatus { box_id });
                    self.runtime
                        .send_operator_command(ClientCommand::QuestBoxRfidListCards { box_id });
                }
                _ => {}
            }
        }
        self.route = Route::BoxDetail { box_id, tab };
        cx.notify();
    }

    pub fn l10n(&self) -> L10n {
        let cfg = self.runtime.config_snapshot();
        L10n(Language::from_config_str(&cfg.language))
    }

    pub fn toggle_language(&mut self, cx: &mut Context<Self>) {
        let next = self.l10n().lang().toggle();
        self.set_language(next, cx);
    }

    pub fn toggle_theme(&mut self, currently_dark: bool, cx: &mut Context<Self>) {
        let next = if currently_dark { "light" } else { "dark" };
        self.runtime.update_config_async(move |c| {
            c.theme = next.to_string();
        });
        cx.notify();
    }

    pub fn set_language(&mut self, next: Language, cx: &mut Context<Self>) {
        self.runtime.set_language(next.as_config_str());
        let l = L10n(next);
        self.raw_cmd_input.update(cx, |i, _| {
            i.set_placeholder(l.tr(
                "Type Hub command (e.g. LIST_DEVICES or STAGE_READY:0,255,0)",
                "Команда приемнику (например LIST_DEVICES или STAGE_READY:0,255,0)",
            ));
        });
        self.rename_input.update(cx, |i, _| {
            i.set_placeholder(l.tr(
                "e.g. Red Team, Host, Player 1",
                "например Красные, Ведущий, Игрок 1",
            ));
        });
        cx.notify();
    }

    pub fn submit_box_rename(&mut self, box_id: u8, raw_name: String, cx: &mut Context<Self>) {
        let l = self.l10n();
        let trimmed = raw_name.trim().to_string();
        let is_clear = trimmed.is_empty();
        self.runtime
            .rename_box(box_id, if is_clear { None } else { Some(trimmed.clone()) });
        if is_clear {
            self.rename_input.update(cx, |input, cx| {
                input.set_text(String::new(), cx);
            });
            let msg = match l.lang() {
                Language::En => format!("Reset Box {box_id} name"),
                Language::Ru => format!("Имя кнопки {box_id} сброшено"),
            };
            self.set_toast(msg, cx);
        } else {
            let msg = match l.lang() {
                Language::En => format!("Renamed Box {box_id} to '{trimmed}'"),
                Language::Ru => format!("Кнопка {box_id} переименована в «{trimmed}»"),
            };
            self.set_toast(msg, cx);
        }
    }

    pub fn refresh_serial_ports(&mut self, cx: &mut Context<Self>) {
        self.serial_ports = self.runtime.list_serial_ports_sync(self.show_all_com_ports);
        cx.notify();
    }

    pub fn trigger_ble_scan(&mut self, cx: &mut Context<Self>) {
        if self.ble_scanning {
            return;
        }
        self.ble_scanning = true;
        self.ble_scan_error = None;
        let slot = Arc::clone(&self.ble_pending_result);
        self.runtime.scan_ble_async(move |res| {
            *slot.lock().unwrap_or_else(|e| e.into_inner()) = Some(res);
        });
        cx.notify();
    }

    pub fn set_toast(&mut self, msg: impl Into<String>, cx: &mut Context<Self>) {
        let txt = msg.into();
        self.toast = Some(txt.clone());
        cx.notify();
        cx.spawn(async move |this, cx| {
            Timer::after(Duration::from_millis(2_400)).await;
            let _ = this.update(cx, |v, cx| {
                if v.toast.as_deref() == Some(txt.as_str()) {
                    v.toast = None;
                    cx.notify();
                }
            });
        })
        .detach();
    }

    pub fn submit_raw_command(&mut self, line: String, cx: &mut Context<Self>) {
        let l = self.l10n();
        let trimmed = line.trim().to_string();
        if trimmed.is_empty() {
            return;
        }
        if trimmed.contains(['\r', '\n', '\0']) {
            self.set_toast(
                l.tr(
                    "Raw commands cannot contain newlines or control chars",
                    "Команда не может содержать переводы строк или управляющие символы",
                ),
                cx,
            );
            return;
        }
        if trimmed.len() > CMD_MAX_PAYLOAD_BYTES {
            self.set_toast(
                l.tr(
                    "Command exceeds 127-byte Hub limit",
                    "Команда превышает лимит приемника (127 байт)",
                ),
                cx,
            );
            return;
        }
        self.runtime
            .send_operator_command(ClientCommand::RawCommand { line: trimmed });
        self.raw_cmd_input.update(cx, |input, cx| {
            input.set_text(String::new(), cx);
        });
        cx.notify();
    }

    pub fn apply_port_setting(&mut self, cx: &mut Context<Self>) {
        let l = self.l10n();
        let raw = self.port_input.read(cx).text();
        let Ok(port) = raw.trim().parse::<u16>() else {
            self.set_toast(
                l.tr(
                    "Port must be a number between 1024 and 65535",
                    "Порт должен быть числом от 1024 до 65535",
                ),
                cx,
            );
            return;
        };
        if port < 1024 {
            self.set_toast(
                l.tr("Port must be 1024 or higher", "Порт должен быть не ниже 1024"),
                cx,
            );
            return;
        }
        self.runtime.update_config_async(move |c| c.server_port = port);
        self.runtime.restart_server();
        let msg = match l.lang() {
            Language::En => format!("Restarted driver server on port {port}"),
            Language::Ru => format!("Сервер драйвера перезапущен на порту {port}"),
        };
        self.set_toast(msg, cx);
    }

    fn render_workspace(
        &mut self,
        section: WorkspaceSection,
        snap: &quest_driver_protocol::StateSnapshot,
        pal: &Palette,
        l: L10n,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let dot = match snap.transport.state {
            TransportState::Connected => pal.dot_green,
            TransportState::TestMode => pal.dot_amber,
            TransportState::Reconnecting | TransportState::Connecting => pal.dot_blue,
            TransportState::Disconnected => pal.dot_neutral,
        };
        let st_text = l.transport_label(snap.transport.state);

        let header = div()
            .flex()
            .items_center()
            .justify_between()
            .px_6()
            .py_3p5()
            .bg(pal.header)
            .border_b_1()
            .border_color(pal.border)
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_3()
                    .child(hairline_button_icon(
                        "ws-back-devices",
                        UiIcon::ArrowLeft,
                        l.tr("Devices", "Устройства"),
                        pal,
                        false,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.confirm_forget_all = false;
                            v.route = Route::DevicesHome;
                            cx.notify();
                        }),
                    ))
                    .child(
                        div()
                            .text_base()
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(pal.text_primary)
                            .child(section.title(l)),
                    ),
            )
            .child(
                div()
                    .flex_none()
                    .flex()
                    .items_center()
                    .gap_1p5()
                    .child(status_pill(dot, st_text, pal))
                    .child(toolbar_divider(pal))
                    .child(hairline_button_icon(
                        "ws-restore-standby",
                        UiIcon::Restore,
                        l.tr("Restore Standby", "Сброс в ожидание"),
                        pal,
                        false,
                        snap.transport.state == TransportState::Disconnected,
                        cx.listener(|v, _, _, _| {
                            v.runtime
                                .send_operator_command(ClientCommand::RestoreStandby);
                        }),
                    ))
                    .child(toolbar_divider(pal))
                    .child(theme_toggle_button(
                        "ws-theme-toggle",
                        pal.is_dark,
                        pal,
                        cx.listener({
                            let is_dark = pal.is_dark;
                            move |v, _, _, cx| v.toggle_theme(is_dark, cx)
                        }),
                    ))
                    .child(locale_toggle_button(
                        "ws-lang-toggle",
                        l.lang(),
                        pal,
                        cx.listener(|v, _, _, cx| {
                            v.toggle_language(cx);
                        }),
                    )),
            );

        let nav_divider = |pal: &Palette| {
            div()
                .my_1p5()
                .mx_2()
                .h(px(1.0))
                .bg(pal.border_subtle)
                .into_any_element()
        };
        let nav_item = |sec: WorkspaceSection, cx: &mut Context<Self>| {
            sidebar_nav_item_icon(
                format!("ws-nav-{}", sec.key()),
                sec.icon(),
                sec.title(l),
                sec == section,
                pal,
                cx.listener(move |v, _, _, cx| v.open_workspace(sec, cx)),
            )
        };
        let sidebar = div()
            .w(px(240.0))
            .flex_none()
            .h_full()
            .p_3()
            .bg(pal.sidebar)
            .border_r_1()
            .border_color(pal.border)
            .flex()
            .flex_col()
            .gap_1()
            .child(nav_item(WorkspaceSection::Connection, cx))
            .child(nav_item(WorkspaceSection::Firmware, cx))
            .child(nav_divider(pal))
            .child(nav_item(WorkspaceSection::Buttons, cx))
            .child(nav_item(WorkspaceSection::Phones, cx))
            .child(nav_divider(pal))
            .child(nav_item(WorkspaceSection::Api, cx))
            .child(nav_item(WorkspaceSection::Developer, cx))
            .child(nav_divider(pal))
            .child(nav_item(WorkspaceSection::Application, cx));

        let content = match section {
            WorkspaceSection::Connection => render_connection_section(self, snap, pal, cx),
            WorkspaceSection::Firmware => render_firmware_section(self, snap, pal, cx),
            WorkspaceSection::Buttons => render_lighting_section(self, snap, pal, cx),
            WorkspaceSection::Phones => render_phones_section(self, snap, pal, cx),
            WorkspaceSection::Api => render_api_section(self, snap, pal, cx),
            WorkspaceSection::Developer => render_developer_section(self, snap, pal, cx),
            WorkspaceSection::Application => render_application_section(self, pal, cx),
        };

        div()
            .flex()
            .flex_col()
            .size_full()
            .bg(pal.canvas)
            .child(header)
            .child(
                div()
                    .flex_1()
                    .flex()
                    .min_h(px(0.0))
                    .min_w(px(0.0))
                    .overflow_hidden()
                    .child(sidebar)
                    .child(content),
            )
            .into_any_element()
    }
}

impl Render for DriverAppView {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let cfg = self.runtime.config_snapshot();
        let mode = ThemeMode::from_config_str(&cfg.theme);
        if self.applied_theme_mode != Some(mode) {
            configure_window_appearance(window, mode);
            self.applied_theme_mode = Some(mode);
        }
        let pal = Palette::resolve(mode, window.appearance());
        let l = L10n(Language::from_config_str(&cfg.language));

        self.raw_cmd_input.update(cx, |i, _| i.set_palette(pal));
        self.port_input.update(cx, |i, _| i.set_palette(pal));
        self.rename_input.update(cx, |i, _| i.set_palette(pal));
        self.bomb_time_input.update(cx, |i, _| i.set_palette(pal));
        self.qbox_rfid_uid_input.update(cx, |i, _| i.set_palette(pal));
        self.qbox_rfid_label_input.update(cx, |i, _| i.set_palette(pal));

        let snap = self.runtime.engine.snapshot();
        let viewport_width = window.viewport_size().width;
        let screen = match self.route {
            Route::DevicesHome => render_devices_home(self, &snap, &pal, cx),
            Route::BoxDetail { box_id, tab } => {
                render_box_detail(self, box_id, tab, &snap, &pal, viewport_width, cx)
            }
            Route::Workspace(section) => self.render_workspace(section, &snap, &pal, l, cx),
        };

        let toast_opt = self.toast.clone();

        div()
            .relative()
            .size_full()
            .bg(pal.canvas)
            .text_color(pal.text_primary)
            .child(screen)
            .when_some(toast_opt, |el, txt| {
                el.child(
                    div()
                        .absolute()
                        .bottom_4()
                        .right_4()
                        .px_3p5()
                        .py_2()
                        .rounded_lg()
                        .bg(pal.header)
                        .border_1()
                        .border_color(pal.border)
                        .shadow_md()
                        .text_xs()
                        .text_color(pal.text_primary)
                        .child(txt),
                )
            })
    }
}
