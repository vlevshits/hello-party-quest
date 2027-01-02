use std::collections::{BTreeMap, HashMap};
use std::time::{Duration, Instant};

use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceKind, DeviceSource, DeviceState,
    QuestBoxState, RgbColor, ServerMessage, SystemSeverity, ToyBombState, DEFAULT_BOX_BRIGHTNESS,
    MAX_DEVICES,
};

use crate::codec::{decode_hub_line, HubLine};
use crate::wire_v2;

const LOCK_BURST_WINDOW: Duration = Duration::from_millis(300);

/// Tracks discovered/active button boxes (`1..=10`), scene flags, and Hub v2 telemetry
/// state transitions including `BOX_ID:<id>:STATUS:LOCKED` disambiguation.
#[derive(Debug, Default)]
pub struct DeviceRegistry {
    devices: BTreeMap<u8, DeviceState>,
    pub paused: bool,
    pub probing_box_id: Option<u8>,
    expected_box_locks: HashMap<u8, Instant>,
    broadcast_lock_until: Option<Instant>,
    pending_locked_attempt: Option<(u8, u64)>,
}

impl DeviceRegistry {
    pub fn clear(&mut self) {
        self.devices.clear();
        self.paused = false;
        self.probing_box_id = None;
        self.expected_box_locks.clear();
        self.broadcast_lock_until = None;
        self.pending_locked_attempt = None;
    }

    /// Removes all devices except LAN smartphone buttons (used when USB/BLE disconnects).
    pub fn clear_non_lan_phones(&mut self) {
        self.devices
            .retain(|_, dev| dev.source == DeviceSource::PhoneLan);
        self.paused = false;
        self.probing_box_id = None;
        self.expected_box_locks.clear();
        self.broadcast_lock_until = None;
        self.pending_locked_attempt = None;
    }

    /// Sets the `DeviceSource` on a device slot and returns its updated clone if changed.
    pub fn set_device_source(&mut self, box_id: u8, source: DeviceSource) -> Option<DeviceState> {
        let dev = self.devices.get_mut(&box_id)?;
        if dev.source == source {
            return None;
        }
        dev.source = source;
        Some(dev.clone())
    }

    /// Returns all currently tracked box IDs whose source is not `PhoneLan`.
    pub fn external_box_ids(&self) -> std::collections::BTreeSet<u8> {
        self.devices
            .iter()
            .filter(|(_, d)| d.source != DeviceSource::PhoneLan)
            .map(|(id, _)| *id)
            .collect()
    }

    pub fn snapshot_devices(&self) -> Vec<DeviceState> {
        self.devices.values().cloned().collect()
    }

    pub fn get(&self, box_id: u8) -> Option<&DeviceState> {
        self.devices.get(&box_id)
    }

    pub fn set_device_name(&mut self, box_id: u8, name: Option<String>) -> Option<DeviceState> {
        let dev = self.devices.get_mut(&box_id)?;
        dev.name = name;
        Some(dev.clone())
    }

    pub fn clear_all_device_names(&mut self) {
        for dev in self.devices.values_mut() {
            dev.name = None;
        }
    }

    pub fn has_pending_locked_attempt(&self) -> bool {
        self.pending_locked_attempt.is_some()
    }

    /// Flushes any buffered `BOX_ID:<id>:STATUS:LOCKED` as `ButtonLockedAttempt` when
    /// no trailing `BOX_ID:<id>:CONNECTED` line arrived.
    pub fn flush_pending_locked_attempt(&mut self) -> Option<ServerMessage> {
        self.pending_locked_attempt
            .take()
            .map(|(box_id, ts_ms)| ServerMessage::ButtonLockedAttempt { ts_ms, box_id })
    }

    /// Records upcoming Hub `STATUS:LOCKED` expectations so idempotent lock commands
    /// and status refreshes emit `device_updated` rather than `button_locked_attempt`.
    pub fn record_command_sent(&mut self, cmd: &ClientCommand, now: Instant) {
        let until = now + LOCK_BURST_WINDOW;
        match cmd {
            ClientCommand::Lock { box_id } => {
                self.expected_box_locks.insert(*box_id, until);
            }
            ClientCommand::ConfigBox {
                box_id,
                locked: Some(true),
                ..
            } => {
                self.expected_box_locks.insert(*box_id, until);
            }
            ClientCommand::LockAll
            | ClientCommand::LockOthers { .. }
            | ClientCommand::ConfigAll {
                locked: Some(true), ..
            }
            | ClientCommand::PauseAll
            | ClientCommand::HighlightWinner { .. }
            | ClientCommand::SoloActive { .. }
            | ClientCommand::Probe { .. }
            | ClientCommand::ListDevices => {
                self.broadcast_lock_until = Some(until);
            }
            ClientCommand::RawCommand { line } => {
                let upper = line.trim().to_ascii_uppercase();
                if upper.starts_with("LOCK_ALL")
                    || upper.starts_with("LOCK_OTHERS:")
                    || upper.starts_with("PAUSE_ALL")
                    || upper.starts_with("HIGHLIGHT_WINNER:")
                    || upper.starts_with("SOLO_ACTIVE:")
                    || upper.starts_with("PROBE:")
                    || upper.starts_with("LIST_DEVICES")
                    || upper.starts_with("CONFIG_ALL:")
                    || upper.starts_with("CONFIG_BOX:")
                {
                    self.broadcast_lock_until = Some(until);
                } else if let Some(rest) = upper.strip_prefix("LOCK:") {
                    if let Ok(id) = rest.trim().parse::<u8>() {
                        self.expected_box_locks.insert(id, until);
                    }
                }
            }
            _ => {}
        }
    }

    fn is_expected_lock(&mut self, box_id: u8, now: Instant) -> bool {
        self.expected_box_locks.retain(|_, exp| *exp > now);
        if self.broadcast_lock_until.is_some_and(|u| u <= now) {
            self.broadcast_lock_until = None;
        }
        self.expected_box_locks.remove(&box_id).is_some() || self.broadcast_lock_until.is_some()
    }

    fn ensure_device(
        &mut self,
        box_id: u8,
        ts_ms: u64,
        live_presence: bool,
    ) -> (&mut DeviceState, bool) {
        let is_new = !self.devices.contains_key(&box_id);
        let entry = self.devices.entry(box_id).or_insert_with(|| DeviceState {
            box_id,
            kind: DeviceKind::ButtonBox,
            capabilities: 0,
            name: None,
            source: DeviceSource::Physical,
            online: true,
            status: BoxStatus::Idle,
            locked: false,
            color: RgbColor::new(0, 128, 255),
            animation: AnimationMode::Breathing,
            brightness: DEFAULT_BOX_BRIGHTNESS,
            anim_param: 0,
            fw_version: None,
            last_seen_ms: ts_ms,
            bomb: None,
            quest_box: None,
        });
        if live_presence {
            entry.online = true;
            entry.last_seen_ms = ts_ms;
        }
        (entry, is_new)
    }

    /// Applies one Hub telemetry line and returns zero or more typed `ServerMessage` events.
    pub fn apply_hub_line(&mut self, raw: &str, ts_ms: u64, now: Instant) -> Vec<ServerMessage> {
        let parsed = decode_hub_line(raw);
        let mut events = Vec::new();

        // Flush any buffered STATUS:LOCKED unless the current line is matching CONNECTED
        if let Some((pending_id, _)) = self.pending_locked_attempt {
            let is_matching_connect =
                matches!(parsed, HubLine::BoxConnected { box_id } if box_id == pending_id);
            if is_matching_connect {
                self.pending_locked_attempt = None;
                if let Some(dev) = self.devices.get(&pending_id).cloned() {
                    events.push(ServerMessage::DeviceUpdated { ts_ms, device: dev });
                }
            } else if let Some(msg) = self.flush_pending_locked_attempt() {
                events.push(msg);
            }
        }

        match parsed {
            HubLine::BoxStatus { box_id, status } => match status {
                BoxStatus::Pressed => {
                    let (dev, _) = self.ensure_device(box_id, ts_ms, true);
                    dev.status = BoxStatus::Pressed;
                    dev.locked = false;
                    events.push(ServerMessage::ButtonPressed { ts_ms, box_id });
                }
                BoxStatus::Unregistered => {
                    self.devices.remove(&box_id);
                    events.push(ServerMessage::DeviceUnregistered { ts_ms, box_id });
                }
                BoxStatus::Idle => {
                    let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                    dev.status = BoxStatus::Idle;
                    dev.locked = false;
                    let snapshot = dev.clone();
                    events.push(ServerMessage::DeviceUpdated {
                        ts_ms,
                        device: snapshot,
                    });
                }
                BoxStatus::Locked => {
                    let was_known_and_locked = self
                        .devices
                        .get(&box_id)
                        .is_some_and(|d| d.online && d.locked);
                    let expected = self.is_expected_lock(box_id, now);
                    let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                    dev.status = BoxStatus::Locked;
                    dev.locked = true;
                    let snapshot = dev.clone();

                    if !expected && was_known_and_locked {
                        // Buffer for 1-line lookahead (`device_registry.cpp:545-546` emits
                        // STATUS:LOCKED right before CONNECTED on wake ANNOUNCE).
                        self.pending_locked_attempt = Some((box_id, ts_ms));
                    } else {
                        events.push(ServerMessage::DeviceUpdated {
                            ts_ms,
                            device: snapshot,
                        });
                    }
                }
            },
            HubLine::BoxConnected { box_id } => {
                let (dev, is_new) = self.ensure_device(box_id, ts_ms, true);
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceConnected {
                    ts_ms,
                    device: snapshot,
                    is_new,
                });
            }
            HubLine::BoxDisconnected { box_id } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                let changed = dev.online || dev.status == BoxStatus::Pressed;
                dev.online = false;
                if dev.status == BoxStatus::Pressed {
                    dev.status = if dev.locked {
                        BoxStatus::Locked
                    } else {
                        BoxStatus::Idle
                    };
                }
                let snapshot = dev.clone();
                if changed {
                    events.push(ServerMessage::DeviceUpdated {
                        ts_ms,
                        device: snapshot,
                    });
                }
            }
            HubLine::BoxColor { box_id, color } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                dev.color = color;
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::BoxAnim { box_id, animation } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                dev.animation = animation;
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::BoxFirmware { box_id, fw_version } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                dev.fw_version = Some(fw_version);
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::BoxReleased { box_id } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, true);
                if dev.status == BoxStatus::Pressed {
                    dev.status = if dev.locked {
                        BoxStatus::Locked
                    } else {
                        BoxStatus::Idle
                    };
                }
                events.push(ServerMessage::ButtonReleased { ts_ms, box_id });
            }
            HubLine::BoxLongPress { box_id } => {
                let _ = self.ensure_device(box_id, ts_ms, true);
                events.push(ServerMessage::ButtonLongPress { ts_ms, box_id });
            }
            HubLine::BoxSource { box_id, source } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                dev.source = source;
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::BoxName { box_id, name } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, false);
                dev.name = if name.is_empty() { None } else { Some(name) };
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::DevJoin {
                box_id,
                kind,
                fw_version,
                capabilities,
                name,
            }
            | HubLine::DevOnline {
                box_id,
                kind,
                fw_version,
                capabilities,
                name,
            } => {
                let (dev, is_new) = self.ensure_device(box_id, ts_ms, true);
                dev.kind = kind;
                dev.capabilities = capabilities;
                if !fw_version.is_empty() {
                    dev.fw_version = Some(fw_version);
                }
                if dev.name.is_none() && !name.is_empty() {
                    dev.name = Some(name);
                }
                if kind == DeviceKind::ToyBomb && dev.bomb.is_none() {
                    dev.bomb = Some(ToyBombState::default());
                } else if kind == DeviceKind::QuestBox && dev.quest_box.is_none() {
                    dev.quest_box = Some(QuestBoxState::default());
                }
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceConnected {
                    ts_ms,
                    device: snapshot,
                    is_new,
                });
            }
            HubLine::DevInfo {
                box_id,
                kind,
                online,
                fw_version,
                capabilities,
                name,
            } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, online);
                dev.kind = kind;
                dev.online = online;
                dev.capabilities = capabilities;
                if !fw_version.is_empty() {
                    dev.fw_version = Some(fw_version);
                }
                if dev.name.is_none() && !name.is_empty() {
                    dev.name = Some(name);
                }
                if kind == DeviceKind::ToyBomb && dev.bomb.is_none() {
                    dev.bomb = Some(ToyBombState::default());
                } else if kind == DeviceKind::QuestBox && dev.quest_box.is_none() {
                    dev.quest_box = Some(QuestBoxState::default());
                }
                let snapshot = dev.clone();
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: snapshot,
                });
            }
            HubLine::QuestLinkRx {
                box_id,
                kind,
                msg_type,
                flags,
                payload,
            } => {
                let (dev, _) = self.ensure_device(box_id, ts_ms, true);
                dev.kind = kind;
                match kind {
                    DeviceKind::ToyBomb => {
                        if let Some((evt_kind, bomb_state)) = wire_v2::decode_bomb_state(&payload) {
                            dev.bomb = Some(bomb_state.clone());
                            let snapshot = dev.clone();
                            events.push(ServerMessage::DeviceUpdated {
                                ts_ms,
                                device: snapshot,
                            });
                            if msg_type == wire_v2::QUEST_MSG_DEV_EVENT {
                                events.push(ServerMessage::BombEvent {
                                    ts_ms,
                                    box_id,
                                    event: evt_kind,
                                    state: bomb_state,
                                });
                            }
                        }
                    }
                    DeviceKind::QuestBox => {
                        if msg_type == wire_v2::QUEST_MSG_DEV_STATE
                            && (flags & wire_v2::QBOX_FLAG_RFID_CARD_ENTRY) != 0
                        {
                            if let Some((index, total, card_opt)) =
                                wire_v2::decode_quest_box_rfid_card_entry(&payload)
                            {
                                let qb = dev.quest_box.get_or_insert_with(QuestBoxState::default);
                                if total == 0 {
                                    qb.cards.clear();
                                } else if let Some(card) = card_opt {
                                    if index == 0 {
                                        qb.cards.clear();
                                        qb.cards.push(card);
                                    } else if let Some(existing) =
                                        qb.cards.iter_mut().find(|c| c.uid == card.uid)
                                    {
                                        *existing = card;
                                    } else {
                                        qb.cards.push(card);
                                    }
                                }
                                qb.card_count = qb.cards.len() as u8;
                                let snapshot = dev.clone();
                                events.push(ServerMessage::DeviceUpdated {
                                    ts_ms,
                                    device: snapshot,
                                });
                            }
                        } else if msg_type == wire_v2::QUEST_MSG_DEV_STATE {
                            if let Some(mut qb_state) = wire_v2::decode_quest_box_state(&payload) {
                                if let Some(prev) = dev.quest_box.as_ref() {
                                    qb_state.last_rfid = prev.last_rfid.clone();
                                    qb_state.cards = prev.cards.clone();
                                }
                                dev.quest_box = Some(qb_state);
                                let snapshot = dev.clone();
                                events.push(ServerMessage::DeviceUpdated {
                                    ts_ms,
                                    device: snapshot,
                                });
                            }
                        } else if msg_type == wire_v2::QUEST_MSG_DEV_EVENT {
                            if let Some(scan) = wire_v2::decode_quest_box_rfid_event(&payload) {
                                let qb = dev.quest_box.get_or_insert_with(QuestBoxState::default);
                                qb.last_rfid = Some(scan.clone());
                                let snapshot = dev.clone();
                                events.push(ServerMessage::QuestBoxRfidScanned {
                                    ts_ms,
                                    box_id,
                                    scan,
                                });
                                events.push(ServerMessage::DeviceUpdated {
                                    ts_ms,
                                    device: snapshot,
                                });
                            }
                        }
                    }
                    _ => {}
                }
            }
            HubLine::SystemMsg { text } => {
                self.handle_system_msg(&text, ts_ms, &mut events);
            }
            HubLine::HubFirmware { .. }
            | HubLine::HubRadio { .. }
            | HubLine::PhoneApStatus { .. }
            | HubLine::Other(_) => {}
        }

        events
    }

    fn handle_system_msg(&mut self, text: &str, ts_ms: u64, events: &mut Vec<ServerMessage>) {
        // Suppress repetitive 3s keepalive heartbeat from WS `system_message` fanout
        if text == "Receiver hub is active and listening..." {
            return;
        }

        if text == "PAUSE_ALL_ACTIVE" {
            self.paused = true;
            self.broadcast_lock_until = None;
            for dev in self.devices.values_mut() {
                dev.locked = true;
                dev.status = BoxStatus::Locked;
                dev.color = RgbColor::new(60, 45, 10);
                dev.animation = AnimationMode::Still;
                dev.last_seen_ms = ts_ms;
                events.push(ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: dev.clone(),
                });
            }
        } else if text == "RESUME_ALL_COMPLETE" {
            self.paused = false;
        } else if text == "STANDBY_RESTORED" {
            self.paused = false;
            self.probing_box_id = None;
            for dev in self.devices.values_mut() {
                dev.anim_param = 0;
            }
        } else if text == "PROBE_RESTORED" {
            self.probing_box_id = None;
        } else if let Some(id_str) = text.strip_prefix("PROBE_ACTIVE:") {
            self.broadcast_lock_until = None;
            if let Ok(id) = id_str.trim().parse::<u8>() {
                self.probing_box_id = Some(id);
            }
        } else if text.starts_with("WINNER_HIGHLIGHTED:") || text.starts_with("SOLO_ACTIVE:") {
            self.broadcast_lock_until = None;
        } else if let Some(val_str) = text.strip_prefix("BRIGHTNESS_ALL:") {
            if let Ok(brt) = val_str.trim().parse::<u8>() {
                for dev in self.devices.values_mut() {
                    dev.brightness = brt;
                    dev.last_seen_ms = ts_ms;
                    events.push(ServerMessage::DeviceUpdated {
                        ts_ms,
                        device: dev.clone(),
                    });
                }
            }
        } else if let Some(rest) = text.strip_prefix("BRIGHTNESS:") {
            if let Some((id_str, val_str)) = rest.split_once(':') {
                if let (Ok(id), Ok(brt)) = (id_str.parse::<u8>(), val_str.trim().parse::<u8>()) {
                    if let Some(dev) = self.devices.get_mut(&id) {
                        dev.brightness = brt;
                        dev.last_seen_ms = ts_ms;
                        events.push(ServerMessage::DeviceUpdated {
                            ts_ms,
                            device: dev.clone(),
                        });
                    }
                }
            }
        } else if let Some(val_str) = text.strip_prefix("PARAM_ALL:") {
            if let Ok(param) = val_str.trim().parse::<u8>() {
                for dev in self.devices.values_mut() {
                    dev.anim_param = param;
                    dev.last_seen_ms = ts_ms;
                    events.push(ServerMessage::DeviceUpdated {
                        ts_ms,
                        device: dev.clone(),
                    });
                }
            }
        } else if let Some(rest) = text.strip_prefix("PARAM:") {
            if let Some((id_str, val_str)) = rest.split_once(':') {
                if let (Ok(id), Ok(param)) = (id_str.parse::<u8>(), val_str.trim().parse::<u8>()) {
                    if let Some(dev) = self.devices.get_mut(&id) {
                        dev.anim_param = param;
                        dev.last_seen_ms = ts_ms;
                        events.push(ServerMessage::DeviceUpdated {
                            ts_ms,
                            device: dev.clone(),
                        });
                    }
                }
            }
        } else if let Some(rest) = text.strip_prefix("[NEW DEVICE] Box ID:") {
            if let Some(id_str) = rest.split('|').next() {
                if let Ok(box_id) = id_str.trim().parse::<u8>() {
                    if (1..=MAX_DEVICES).contains(&box_id) {
                        let (dev, is_new) = self.ensure_device(box_id, ts_ms, true);
                        let snapshot = dev.clone();
                        events.push(ServerMessage::DeviceConnected {
                            ts_ms,
                            device: snapshot,
                            is_new,
                        });
                    }
                }
            }
        }

        let severity = if text.contains("ERROR") || text.contains("error") {
            SystemSeverity::Error
        } else if text.contains("full") || text.contains("WARN") {
            SystemSeverity::Warning
        } else {
            SystemSeverity::Info
        };
        events.push(ServerMessage::SystemMessage {
            ts_ms,
            message: text.to_string(),
            severity,
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disambiguates_locked_attempt_vs_command_vs_wake_announce() {
        let mut reg = DeviceRegistry::default();
        let now = Instant::now();

        // Discover and lock box 1 via command
        reg.record_command_sent(&ClientCommand::Lock { box_id: 1 }, now);
        let ev1 = reg.apply_hub_line("BOX_ID:1:STATUS:LOCKED", 100, now);
        assert!(matches!(ev1.as_slice(), [ServerMessage::DeviceUpdated { .. }]));

        // Idempotent LOCK:1 while already locked -> still device_updated
        reg.record_command_sent(&ClientCommand::Lock { box_id: 1 }, now);
        let ev2 = reg.apply_hub_line("BOX_ID:1:STATUS:LOCKED", 200, now);
        assert!(matches!(ev2.as_slice(), [ServerMessage::DeviceUpdated { .. }]));

        // Unsolicited STATUS:LOCKED followed immediately by CONNECTED -> wake ANNOUNCE, not locked_attempt
        let ev3 = reg.apply_hub_line("BOX_ID:1:STATUS:LOCKED", 300, now);
        assert!(ev3.is_empty());
        let ev4 = reg.apply_hub_line("BOX_ID:1:CONNECTED", 301, now);
        assert!(matches!(
            ev4.as_slice(),
            [
                ServerMessage::DeviceUpdated { .. },
                ServerMessage::DeviceConnected { .. }
            ]
        ));

        // Unsolicited STATUS:LOCKED with no CONNECTED -> button_locked_attempt on flush
        let ev5 = reg.apply_hub_line("BOX_ID:1:STATUS:LOCKED", 400, now);
        assert!(ev5.is_empty());
        let flushed = reg.flush_pending_locked_attempt().unwrap();
        assert_eq!(
            flushed,
            ServerMessage::ButtonLockedAttempt {
                ts_ms: 400,
                box_id: 1
            }
        );
    }

    #[test]
    fn pause_all_updates_cached_amber_still() {
        let mut reg = DeviceRegistry::default();
        let now = Instant::now();
        reg.apply_hub_line("BOX_ID:1:STATUS:IDLE", 10, now);
        reg.record_command_sent(&ClientCommand::PauseAll, now);
        reg.apply_hub_line("BOX_ID:1:STATUS:LOCKED", 20, now);
        let evs = reg.apply_hub_line("SYSTEM_MSG:PAUSE_ALL_ACTIVE", 21, now);
        assert!(reg.paused);
        let dev = reg.get(1).unwrap();
        assert_eq!(dev.color, RgbColor::new(60, 45, 10));
        assert_eq!(dev.animation, AnimationMode::Still);
        assert!(evs
            .iter()
            .any(|e| matches!(e, ServerMessage::DeviceUpdated { .. })));
    }

    #[test]
    fn disconnect_marks_box_offline_survives_hub_echoes_and_reconnects() {
        let mut reg = DeviceRegistry::default();
        let now = Instant::now();

        let ev_conn = reg.apply_hub_line("BOX_ID:1:CONNECTED", 100, now);
        assert!(matches!(
            ev_conn.as_slice(),
            [ServerMessage::DeviceConnected { .. }]
        ));
        assert!(reg.get(1).unwrap().online);

        let ev_disc = reg.apply_hub_line("BOX_ID:1:DISCONNECTED", 200, now);
        assert!(matches!(
            ev_disc.as_slice(),
            [ServerMessage::DeviceUpdated { device, .. }] if !device.online
        ));
        assert!(!reg.get(1).unwrap().online);

        // Hub config echoes while offline must not flip `online` back to true
        reg.apply_hub_line("BOX_ID:1:COLOR:255,0,0", 210, now);
        reg.apply_hub_line("BOX_ID:1:ANIM:RAINBOW", 211, now);
        reg.apply_hub_line("BOX_ID:1:STATUS:IDLE", 212, now);
        reg.apply_hub_line("BOX_ID:1:FW:2.0", 213, now);
        assert!(!reg.get(1).unwrap().online);
        assert_eq!(reg.get(1).unwrap().fw_version.as_deref(), Some("2.0"));

        // Live reconnect brings box back online
        let ev_reconn = reg.apply_hub_line("BOX_ID:1:CONNECTED", 300, now);
        assert!(matches!(
            ev_reconn.as_slice(),
            [ServerMessage::DeviceConnected { device, .. }] if device.online
        ));
        assert!(reg.get(1).unwrap().online);
    }
}
