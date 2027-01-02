use std::collections::BTreeMap;

use quest_driver_protocol::{
    AnimationMode, BombEventKind, BombGameState, BombWireKind, ClientCommand, DeviceKind,
    EmulateEventKind, ErrorCode, QuestBoxLedMode, QuestBoxRfidScan, QuestBoxState, RgbColor,
    ToyBombState, DEFAULT_BOX_BRIGHTNESS, DEFAULT_SLEEP_TIMEOUT_MIN, MAX_DEVICES,
};

use crate::wire_v2;

#[derive(Debug, Clone)]
struct VirtualBox {
    box_id: u8,
    active: bool,
    locked: bool,
    soft_locked: bool,
    r: u8,
    g: u8,
    b: u8,
    anim_mode: AnimationMode,
    standby_r: u8,
    standby_g: u8,
    standby_b: u8,
    standby_anim: AnimationMode,
    brightness: u8,
    anim_param: u8,
    sleep_timeout_min: u8,
}

#[derive(Debug, Clone)]
struct BackupState {
    box_id: u8,
    locked: bool,
    soft_locked: bool,
    r: u8,
    g: u8,
    b: u8,
    anim_mode: AnimationMode,
    anim_param: u8,
}

const VIRTUAL_PALETTE: [RgbColor; 10] = [
    RgbColor::new(37, 99, 235),
    RgbColor::new(34, 197, 94),
    RgbColor::new(245, 158, 11),
    RgbColor::new(6, 182, 212),
    RgbColor::new(239, 68, 68),
    RgbColor::new(132, 204, 22),
    RgbColor::new(249, 115, 22),
    RgbColor::new(244, 244, 245),
    RgbColor::new(59, 130, 246),
    RgbColor::new(16, 185, 129),
];

#[derive(Debug, Clone)]
struct VirtualQuestBox {
    state: QuestBoxState,
    cards: Vec<(String, String, u8)>,
}

/// In-memory Receiver Hub v3.0 simulator used by Virtual Test Mode.
///
/// Emits exact Hub v3.0 ASCII lines (including `QL_RX`, `DEV_JOIN`, `DEV_INFO`, and
/// `HUB_RADIO`) so `DriverEngine` and `DeviceRegistry` behave identically to hardware.
#[derive(Debug)]
pub struct VirtualHubSimulator {
    boxes: BTreeMap<u8, VirtualBox>,
    bombs: BTreeMap<u8, ToyBombState>,
    quest_boxes: BTreeMap<u8, VirtualQuestBox>,
    hub_channel: u8,
    hub_mac: String,
    pairing_open: bool,
    backup_states: Vec<BackupState>,
    is_paused: bool,
    is_probing: bool,
}

impl VirtualHubSimulator {
    pub fn new(box_count: u8) -> (Self, Vec<String>) {
        let count = box_count.clamp(1, MAX_DEVICES);
        let mut boxes = BTreeMap::new();
        let hub_channel = 6u8;
        let hub_mac = "02:00:00:00:00:01".to_string();
        let mut lines = vec![
            "SYSTEM_MSG:HUB_FW:3.0".to_string(),
            format!("SYSTEM_MSG:HUB_RADIO:CH={hub_channel}:MAC={hub_mac}:PAIR=OPEN"),
        ];
        for id in 1..=count {
            let color = VIRTUAL_PALETTE[(id - 1) as usize % VIRTUAL_PALETTE.len()];
            let vb = VirtualBox {
                box_id: id,
                active: true,
                locked: false,
                soft_locked: false,
                r: color.r,
                g: color.g,
                b: color.b,
                anim_mode: AnimationMode::Breathing,
                standby_r: color.r,
                standby_g: color.g,
                standby_b: color.b,
                standby_anim: AnimationMode::Breathing,
                brightness: DEFAULT_BOX_BRIGHTNESS,
                anim_param: 0,
                sleep_timeout_min: DEFAULT_SLEEP_TIMEOUT_MIN,
            };
            lines.extend(emit_box_full_state(&vb));
            lines.push(format!("BOX_ID:{id}:CONNECTED"));
            lines.push(format!("BOX_ID:{id}:FW:3.0"));
            boxes.insert(id, vb);
        }

        (
            Self {
                boxes,
                bombs: BTreeMap::new(),
                quest_boxes: BTreeMap::new(),
                hub_channel,
                hub_mac,
                pairing_open: true,
                backup_states: Vec::new(),
                is_paused: false,
                is_probing: false,
            },
            lines,
        )
    }

    fn next_free_id(&self) -> Option<u8> {
        (1..=MAX_DEVICES).find(|id| {
            !self.boxes.get(id).is_some_and(|b| b.active)
                && !self.bombs.contains_key(id)
                && !self.quest_boxes.contains_key(id)
        })
    }

    pub fn add_virtual_prop(&mut self, kind: DeviceKind) -> Result<(u8, Vec<String>), (ErrorCode, String)> {
        let Some(id) = self.next_free_id() else {
            return Err((
                ErrorCode::InvalidParams,
                format!("All {MAX_DEVICES} virtual device slots are occupied"),
            ));
        };
        let mut lines = Vec::new();
        match kind {
            DeviceKind::ToyBomb => {
                let st = ToyBombState::default();
                let caps = wire_v2::QUEST_CAP_COUNTDOWN | wire_v2::QUEST_CAP_OTA;
                lines.push(format!("DEV_JOIN:{id}:2:2.0:{caps:04X}:ToyBomb"));
                lines.push(format!(
                    "QL_RX:{id}:2:{:02X}:00:{}",
                    wire_v2::QUEST_MSG_DEV_STATE,
                    wire_v2::encode_bomb_state(BombEventKind::Status, &st)
                ));
                self.bombs.insert(id, st);
            }
            DeviceKind::QuestBox => {
                let st = QuestBoxState {
                    motor_calibrated: true,
                    card_count: 1,
                    ..Default::default()
                };
                let caps = wire_v2::QUEST_CAP_LOCKS
                    | wire_v2::QUEST_CAP_MOTOR
                    | wire_v2::QUEST_CAP_RFID
                    | wire_v2::QUEST_CAP_RGB_LED
                    | wire_v2::QUEST_CAP_OTA;
                lines.push(format!("DEV_JOIN:{id}:3:2.0:{caps:04X}:QuestBox"));
                lines.push(format!(
                    "QL_RX:{id}:3:{:02X}:00:{}",
                    wire_v2::QUEST_MSG_DEV_STATE,
                    wire_v2::encode_quest_box_state(&st)
                ));
                let cards = vec![("04 A1 B2 C3".to_string(), "Master Key".to_string(), 0x01)];
                lines.extend(emit_quest_box_card_list(id, &cards));
                self.quest_boxes.insert(
                    id,
                    VirtualQuestBox {
                        state: st,
                        cards,
                    },
                );
            }
            _ => {
                return Err((
                    ErrorCode::InvalidParams,
                    format!("Unsupported virtual prop kind: {kind:?}"),
                ));
            }
        }
        Ok((id, lines))
    }

    pub fn tick_1s(&mut self) -> Vec<String> {
        let mut out = Vec::new();
        for (&id, bomb) in self.bombs.iter_mut() {
            if bomb.state == BombGameState::Running {
                if bomb.remaining_sec <= 1 {
                    bomb.remaining_sec = 0;
                    bomb.state = BombGameState::Fail;
                    out.push(format!(
                        "QL_RX:{id}:2:{:02X}:00:{}",
                        wire_v2::QUEST_MSG_DEV_EVENT,
                        wire_v2::encode_bomb_state(BombEventKind::Exploded, bomb)
                    ));
                } else {
                    bomb.remaining_sec -= 1;
                    out.push(format!(
                        "QL_RX:{id}:2:{:02X}:00:{}",
                        wire_v2::QUEST_MSG_DEV_STATE,
                        wire_v2::encode_bomb_state(BombEventKind::Status, bomb)
                    ));
                }
            }
        }
        out
    }

    pub fn emulate_bomb_wire_cut(
        &mut self,
        box_id: u8,
        wire: BombWireKind,
    ) -> Result<Vec<String>, (ErrorCode, String)> {
        let Some(bomb) = self.bombs.get_mut(&box_id) else {
            return Err((
                ErrorCode::InvalidParams,
                format!("No virtual ToyBomb at ID {box_id}"),
            ));
        };
        let evt = match wire {
            BombWireKind::Fake => {
                bomb.wire_fake_intact = false;
                if bomb.state == BombGameState::Running {
                    bomb.state = BombGameState::Fail;
                    BombEventKind::Exploded
                } else {
                    BombEventKind::Status
                }
            }
            BombWireKind::Real => {
                bomb.wire_real_intact = false;
                if bomb.state == BombGameState::Running && bomb.wire_fake_intact {
                    bomb.state = BombGameState::Success;
                    BombEventKind::Disarmed
                } else {
                    BombEventKind::Status
                }
            }
        };
        let msg_type = if evt == BombEventKind::Status {
            wire_v2::QUEST_MSG_DEV_STATE
        } else {
            wire_v2::QUEST_MSG_DEV_EVENT
        };
        Ok(vec![format!(
            "QL_RX:{box_id}:2:{msg_type:02X}:00:{}",
            wire_v2::encode_bomb_state(evt, bomb)
        )])
    }

    pub fn emulate_quest_box_rfid(
        &mut self,
        box_id: u8,
        uid: &str,
        label: Option<&str>,
        authorized: Option<bool>,
        lock_mask: Option<u8>,
    ) -> Result<Vec<String>, (ErrorCode, String)> {
        let Some(qb) = self.quest_boxes.get_mut(&box_id) else {
            return Err((
                ErrorCode::InvalidParams,
                format!("No virtual QuestBox at ID {box_id}"),
            ));
        };
        let (uid_bytes, uid_len) =
            wire_v2::parse_uid_hex(uid).map_err(|m| (ErrorCode::InvalidParams, m))?;
        let norm_uid = wire_v2::format_uid_hex(&uid_bytes, uid_len);
        let matched = qb.cards.iter().find(|(u, _, _)| u == &norm_uid).cloned();
        let (auth, mask, lbl) = match (authorized, matched) {
            (Some(a), Some((_, l, m))) => (a, lock_mask.unwrap_or(m), label.unwrap_or(&l).to_string()),
            (Some(a), None) => (
                a,
                lock_mask.unwrap_or(0),
                label.unwrap_or("Simulated Tag").to_string(),
            ),
            (None, Some((_, l, m))) => (true, lock_mask.unwrap_or(m), label.unwrap_or(&l).to_string()),
            (None, None) => (false, 0, label.unwrap_or("Unknown Tag").to_string()),
        };

        let scan = QuestBoxRfidScan {
            uid: norm_uid,
            label: lbl,
            authorized: auth,
            lock_mask: mask,
        };
        qb.state.last_rfid = Some(scan.clone());
        let mut out = vec![format!(
            "QL_RX:{box_id}:3:{:02X}:00:{}",
            wire_v2::QUEST_MSG_DEV_EVENT,
            wire_v2::encode_quest_box_rfid_event(&scan)
        )];
        if auth && qb.state.rfid_auto_unlock && mask != 0 {
            qb.state.locks_energized_mask = mask;
            qb.state.led_mode = QuestBoxLedMode::Unlocked;
            out.push(format!(
                "QL_RX:{box_id}:3:{:02X}:00:{}",
                wire_v2::QUEST_MSG_DEV_STATE,
                wire_v2::encode_quest_box_state(&qb.state)
            ));
        }
        Ok(out)
    }

    fn hub_radio_line(&self) -> String {
        format!(
            "SYSTEM_MSG:HUB_RADIO:CH={}:MAC={}:PAIR={}",
            self.hub_channel,
            self.hub_mac,
            if self.pairing_open { "OPEN" } else { "LOCKED" }
        )
    }

    fn execute_ql_tx(&mut self, id: u8, payload_hex: &str) -> Vec<String> {
        let Ok(bytes) = hex::decode(payload_hex.trim()) else {
            return vec!["SYSTEM_MSG:QL_TX_ERR:INVALID_HEX".to_string()];
        };
        if let Some(bomb) = self.bombs.get_mut(&id) {
            if bytes.len() >= 3 {
                let op = bytes[0];
                let dur = u16::from_le_bytes([bytes[1], bytes[2]]);
                let evt = match op {
                    wire_v2::BOMB_CMD_SET_TIME if dur > 0 => {
                        bomb.duration_sec = dur;
                        if matches!(bomb.state, BombGameState::Start | BombGameState::Stopped) {
                            bomb.remaining_sec = dur;
                        }
                        BombEventKind::Status
                    }
                    wire_v2::BOMB_CMD_START => {
                        if bomb.state != BombGameState::Running {
                            if bomb.state != BombGameState::Stopped {
                                bomb.remaining_sec = bomb.duration_sec;
                                bomb.wire_real_intact = true;
                                bomb.wire_fake_intact = true;
                            }
                            bomb.state = BombGameState::Running;
                        }
                        BombEventKind::Armed
                    }
                    wire_v2::BOMB_CMD_STOP => {
                        if bomb.state == BombGameState::Running {
                            bomb.state = BombGameState::Stopped;
                        }
                        BombEventKind::Stopped
                    }
                    wire_v2::BOMB_CMD_RESET => {
                        bomb.state = BombGameState::Start;
                        bomb.remaining_sec = bomb.duration_sec;
                        bomb.wire_real_intact = true;
                        bomb.wire_fake_intact = true;
                        BombEventKind::Reset
                    }
                    _ => BombEventKind::Status,
                };
                let msg_type = if evt == BombEventKind::Status {
                    wire_v2::QUEST_MSG_DEV_STATE
                } else {
                    wire_v2::QUEST_MSG_DEV_EVENT
                };
                return vec![format!(
                    "QL_RX:{id}:2:{msg_type:02X}:00:{}",
                    wire_v2::encode_bomb_state(evt, bomb)
                )];
            }
        }
        if let Some(qb) = self.quest_boxes.get_mut(&id) {
            if !bytes.is_empty() {
                match bytes[0] {
                    wire_v2::QBOX_CMD_UNLOCK_PULSE if bytes.len() >= 4 => {
                        qb.state.locks_energized_mask = bytes[1];
                        qb.state.led_mode = QuestBoxLedMode::Unlocked;
                    }
                    wire_v2::QBOX_CMD_UNLOCK_SEQ if bytes.len() >= 6 => {
                        qb.state.locks_energized_mask = bytes[1];
                        qb.state.sequence_running = false;
                        qb.state.led_mode = QuestBoxLedMode::Unlocked;
                    }
                    wire_v2::QBOX_CMD_LOCK_ALL => {
                        qb.state.locks_energized_mask = 0;
                        qb.state.sequence_running = false;
                    }
                    wire_v2::QBOX_CMD_MOTOR_HOME => {
                        qb.state.motor_pos = 200;
                        qb.state.motor_calibrated = true;
                        qb.state.motor_homing = false;
                        qb.state.motor_moving = false;
                        qb.state.limit_switch = true;
                        qb.state.led_mode = QuestBoxLedMode::Breathe;
                    }
                    wire_v2::QBOX_CMD_MOTOR_MOVE if bytes.len() >= 5 => {
                        let delta = i32::from_le_bytes([bytes[1], bytes[2], bytes[3], bytes[4]]);
                        qb.state.motor_pos = (qb.state.motor_pos + delta).clamp(200, 21200);
                        qb.state.limit_switch = qb.state.motor_pos <= 200;
                        qb.state.motor_moving = false;
                    }
                    wire_v2::QBOX_CMD_MOTOR_MOVE_TO if bytes.len() >= 5 => {
                        let pos = i32::from_le_bytes([bytes[1], bytes[2], bytes[3], bytes[4]]);
                        qb.state.motor_pos = pos.clamp(200, 21200);
                        qb.state.limit_switch = qb.state.motor_pos <= 200;
                        qb.state.motor_moving = false;
                    }
                    wire_v2::QBOX_CMD_MOTOR_STOP => {
                        qb.state.motor_moving = false;
                        qb.state.motor_homing = false;
                        qb.state.led_mode = QuestBoxLedMode::Breathe;
                    }
                    wire_v2::QBOX_CMD_SET_LED if bytes.len() >= 7 => {
                        qb.state.led_mode = QuestBoxLedMode::from_wire(bytes[1]);
                        if qb.state.led_mode == QuestBoxLedMode::Solid {
                            qb.state.led_color = RgbColor::new(bytes[2], bytes[3], bytes[4]);
                        }
                    }
                    wire_v2::QBOX_CMD_RFID_SET_AUTO_UNLOCK if bytes.len() >= 2 => {
                        qb.state.rfid_auto_unlock = bytes[1] != 0;
                    }
                    wire_v2::QBOX_CMD_RFID_UPSERT_CARD if bytes.len() >= 26 => {
                        let uid_len = bytes[1].min(7);
                        let uid_str = wire_v2::format_uid_hex(&bytes[2..9], uid_len);
                        let lock_mask = bytes[9];
                        let end = bytes[10..26].iter().position(|&b| b == 0).unwrap_or(16);
                        let label = String::from_utf8_lossy(&bytes[10..10 + end]).trim().to_string();
                        if let Some(existing) = qb.cards.iter_mut().find(|(u, _, _)| u == &uid_str) {
                            existing.1 = label;
                            existing.2 = lock_mask;
                        } else {
                            qb.cards.push((uid_str, label, lock_mask));
                        }
                        qb.state.card_count = qb.cards.len() as u8;
                        let mut out = vec![format!(
                            "QL_RX:{id}:3:{:02X}:00:{}",
                            wire_v2::QUEST_MSG_DEV_STATE,
                            wire_v2::encode_quest_box_state(&qb.state)
                        )];
                        out.extend(emit_quest_box_card_list(id, &qb.cards));
                        return out;
                    }
                    wire_v2::QBOX_CMD_RFID_DELETE_CARD if bytes.len() >= 9 => {
                        let uid_len = bytes[1].min(7);
                        let uid_str = wire_v2::format_uid_hex(&bytes[2..9], uid_len);
                        qb.cards.retain(|(u, _, _)| u != &uid_str);
                        qb.state.card_count = qb.cards.len() as u8;
                        let mut out = vec![format!(
                            "QL_RX:{id}:3:{:02X}:00:{}",
                            wire_v2::QUEST_MSG_DEV_STATE,
                            wire_v2::encode_quest_box_state(&qb.state)
                        )];
                        out.extend(emit_quest_box_card_list(id, &qb.cards));
                        return out;
                    }
                    wire_v2::QBOX_CMD_RFID_RESET_CARDS => {
                        qb.cards.clear();
                        qb.state.card_count = 0;
                        let mut out = vec![format!(
                            "QL_RX:{id}:3:{:02X}:00:{}",
                            wire_v2::QUEST_MSG_DEV_STATE,
                            wire_v2::encode_quest_box_state(&qb.state)
                        )];
                        out.extend(emit_quest_box_card_list(id, &qb.cards));
                        return out;
                    }
                    wire_v2::QBOX_CMD_RFID_LIST_CARDS => {
                        return emit_quest_box_card_list(id, &qb.cards);
                    }
                    _ => {}
                }
                return vec![format!(
                    "QL_RX:{id}:3:{:02X}:00:{}",
                    wire_v2::QUEST_MSG_DEV_STATE,
                    wire_v2::encode_quest_box_state(&qb.state)
                )];
            }
        }
        vec![format!("SYSTEM_MSG:QL_TX_ERR:NOT_V2_DEVICE:{id}")]
    }

    pub fn box_count(&self) -> u8 {
        self.boxes.values().filter(|b| b.active).count() as u8
    }

    fn ensure_slot(&mut self, box_id: u8) -> &mut VirtualBox {
        self.boxes.entry(box_id).or_insert_with(|| {
            let color = VIRTUAL_PALETTE[(box_id.saturating_sub(1)) as usize % VIRTUAL_PALETTE.len()];
            VirtualBox {
                box_id,
                active: false,
                locked: false,
                soft_locked: false,
                r: color.r,
                g: color.g,
                b: color.b,
                anim_mode: AnimationMode::Breathing,
                standby_r: color.r,
                standby_g: color.g,
                standby_b: color.b,
                standby_anim: AnimationMode::Breathing,
                brightness: DEFAULT_BOX_BRIGHTNESS,
                anim_param: 0,
                sleep_timeout_min: DEFAULT_SLEEP_TIMEOUT_MIN,
            }
        })
    }

    fn save_backup(&mut self) {
        self.backup_states = self
            .boxes
            .values()
            .filter(|b| b.active)
            .map(|b| BackupState {
                box_id: b.box_id,
                locked: b.locked,
                soft_locked: b.soft_locked,
                r: b.r,
                g: b.g,
                b: b.b,
                anim_mode: b.anim_mode,
                anim_param: b.anim_param,
            })
            .collect();
    }

    fn restore_backup(&mut self) -> Vec<String> {
        let mut out = Vec::new();
        let backups = std::mem::take(&mut self.backup_states);
        for bk in backups {
            if let Some(b) = self.boxes.get_mut(&bk.box_id) {
                if b.active {
                    b.locked = bk.locked;
                    b.soft_locked = bk.soft_locked;
                    b.r = bk.r;
                    b.g = bk.g;
                    b.b = bk.b;
                    b.anim_mode = bk.anim_mode;
                    b.anim_param = bk.anim_param;
                    out.extend(emit_box_full_state(b));
                }
            }
        }
        out
    }

    /// Simulates a virtual button press/release/long-press.
    pub fn emulate_event(
        &mut self,
        box_id: u8,
        event: EmulateEventKind,
    ) -> Result<Vec<String>, (ErrorCode, String)> {
        if !(1..=MAX_DEVICES).contains(&box_id) {
            return Err((
                ErrorCode::InvalidBoxId,
                format!("box_id {box_id} is outside 1..={MAX_DEVICES}"),
            ));
        }
        let Some(b) = self.boxes.get_mut(&box_id).filter(|b| b.active) else {
            return Err((
                ErrorCode::InvalidBoxId,
                format!("Virtual Box {box_id} is not active"),
            ));
        };

        let lines = match event {
            EmulateEventKind::Pressed => {
                if b.locked {
                    vec![format!("BOX_ID:{box_id}:STATUS:LOCKED")]
                } else {
                    vec![format!("BOX_ID:{box_id}:STATUS:PRESSED")]
                }
            }
            EmulateEventKind::Released => vec![format!("BOX_ID:{box_id}:EVENT:RELEASED")],
            EmulateEventKind::LongPress => vec![format!("BOX_ID:{box_id}:EVENT:LONG_PRESS")],
        };
        Ok(lines)
    }

    /// Applies an encoded Hub ASCII command line and returns the resulting Hub telemetry lines.
    pub fn execute_ascii_line(&mut self, line: &str) -> Vec<String> {
        let cmd = line.trim();
        let mut out = Vec::new();

        if let Some(rest) = cmd.strip_prefix("CONFIG_BOX:") {
            let parts: Vec<&str> = rest.split(':').collect();
            if parts.len() >= 3 {
                if let (Ok(id), Some(c), Some(anim)) = (
                    parts[0].parse::<u8>(),
                    parse_rgb(parts[1]),
                    AnimationMode::from_firmware_str(parts[2]),
                ) {
                    if (1..=MAX_DEVICES).contains(&id) {
                        let b = self.ensure_slot(id);
                        b.r = c.r;
                        b.g = c.g;
                        b.b = c.b;
                        b.standby_r = c.r;
                        b.standby_g = c.g;
                        b.standby_b = c.b;
                        b.anim_mode = anim;
                        b.standby_anim = anim;
                        if let Some(lock_tok) = parts.get(3) {
                            b.locked = parse_lock_flag(lock_tok);
                            b.soft_locked = false;
                        }
                        if b.active {
                            out.push(format!("BOX_ID:{id}:COLOR:{},{},{}", b.r, b.g, b.b));
                            out.push(format!("BOX_ID:{id}:ANIM:{}", b.anim_mode.as_firmware_str()));
                            out.push(format!(
                                "BOX_ID:{id}:STATUS:{}",
                                if b.locked { "LOCKED" } else { "IDLE" }
                            ));
                        }
                    }
                }
            }
        } else if let Some(rest) = cmd.strip_prefix("CONFIG_ALL:") {
            let parts: Vec<&str> = rest.split(':').collect();
            if parts.len() >= 2 {
                if let (Some(c), Some(anim)) =
                    (parse_rgb(parts[0]), AnimationMode::from_firmware_str(parts[1]))
                {
                    let lock_opt = parts.get(2).map(|t| parse_lock_flag(t));
                    for b in self.boxes.values_mut().filter(|b| b.active) {
                        b.r = c.r;
                        b.g = c.g;
                        b.b = c.b;
                        b.standby_r = c.r;
                        b.standby_g = c.g;
                        b.standby_b = c.b;
                        b.anim_mode = anim;
                        b.standby_anim = anim;
                        if let Some(l) = lock_opt {
                            b.locked = l;
                            b.soft_locked = false;
                        }
                        out.push(format!("BOX_ID:{}:COLOR:{},{},{}", b.box_id, b.r, b.g, b.b));
                        out.push(format!(
                            "BOX_ID:{}:ANIM:{}",
                            b.box_id,
                            b.anim_mode.as_firmware_str()
                        ));
                        out.push(format!(
                            "BOX_ID:{}:STATUS:{}",
                            b.box_id,
                            if b.locked { "LOCKED" } else { "IDLE" }
                        ));
                    }
                }
            }
        } else if let Some(rest) = cmd.strip_prefix("SET_ANIM:") {
            if let Some((id_s, anim_s)) = rest.split_once(':') {
                if let (Ok(id), Some(anim)) =
                    (id_s.parse::<u8>(), AnimationMode::from_firmware_str(anim_s))
                {
                    if let Some(b) = self.boxes.get_mut(&id).filter(|b| b.active) {
                        b.anim_mode = anim;
                        b.standby_anim = anim;
                        out.push(format!("BOX_ID:{id}:ANIM:{}", anim.as_firmware_str()));
                    }
                }
            }
        } else if let Some(anim_s) = cmd.strip_prefix("SET_ANIM_ALL:") {
            if let Some(anim) = AnimationMode::from_firmware_str(anim_s) {
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    b.anim_mode = anim;
                    b.standby_anim = anim;
                    out.push(format!("BOX_ID:{}:ANIM:{}", b.box_id, anim.as_firmware_str()));
                }
            }
        } else if let Some(rest) = cmd.strip_prefix("SET_COLOR:") {
            let parts: Vec<&str> = rest.split(':').collect();
            if parts.len() >= 2 {
                if let (Ok(id), Some(c)) = (parts[0].parse::<u8>(), parse_rgb(parts[1])) {
                    if (1..=MAX_DEVICES).contains(&id) {
                        let anim_opt = parts.get(2).and_then(|s| AnimationMode::from_firmware_str(s));
                        let b = self.ensure_slot(id);
                        b.r = c.r;
                        b.g = c.g;
                        b.b = c.b;
                        if b.locked {
                            b.soft_locked = true;
                        }
                        if let Some(anim) = anim_opt {
                            b.anim_mode = anim;
                        }
                        if b.active {
                            out.push(format!("BOX_ID:{id}:COLOR:{},{},{}", b.r, b.g, b.b));
                            out.push(format!("BOX_ID:{id}:ANIM:{}", b.anim_mode.as_firmware_str()));
                        }
                    }
                }
            }
        } else if cmd == "PAUSE_ALL" {
            if !self.is_paused {
                self.save_backup();
                self.is_paused = true;
            }
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = true;
                b.soft_locked = true;
                b.r = 60;
                b.g = 45;
                b.b = 10;
                b.anim_mode = AnimationMode::Still;
                out.push(format!("BOX_ID:{}:STATUS:LOCKED", b.box_id));
            }
            out.push("SYSTEM_MSG:PAUSE_ALL_ACTIVE".to_string());
        } else if cmd == "RESUME_ALL" {
            if self.is_paused {
                self.is_paused = false;
                out.extend(self.restore_backup());
            } else {
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    b.locked = false;
                    b.soft_locked = false;
                    out.push(format!("BOX_ID:{}:STATUS:IDLE", b.box_id));
                }
            }
            out.push("SYSTEM_MSG:RESUME_ALL_COMPLETE".to_string());
        } else if let Some(tail) = cmd.strip_prefix("STAGE_READY") {
            let c = tail
                .strip_prefix(':')
                .and_then(parse_rgb)
                .unwrap_or(RgbColor::new(255, 0, 0));
            self.is_paused = false;
            self.is_probing = false;
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = false;
                b.soft_locked = false;
                b.r = c.r;
                b.g = c.g;
                b.b = c.b;
                b.anim_mode = AnimationMode::Pulse;
                out.extend(emit_box_full_state(b));
            }
            out.push("SYSTEM_MSG:STAGE_READY_ACTIVE".to_string());
        } else if let Some(tail) = cmd.strip_prefix("STAGE_GO") {
            let c = tail
                .strip_prefix(':')
                .and_then(parse_rgb)
                .unwrap_or(RgbColor::new(0, 255, 0));
            self.is_paused = false;
            self.is_probing = false;
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = false;
                b.soft_locked = false;
                b.r = c.r;
                b.g = c.g;
                b.b = c.b;
                b.anim_mode = AnimationMode::Circle;
                out.extend(emit_box_full_state(b));
            }
            out.push("SYSTEM_MSG:STAGE_GO_ACTIVE".to_string());
        } else if cmd == "RESTORE_STANDBY" {
            self.is_paused = false;
            self.is_probing = false;
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = false;
                b.soft_locked = false;
                b.r = b.standby_r;
                b.g = b.standby_g;
                b.b = b.standby_b;
                b.anim_mode = b.standby_anim;
                b.anim_param = 0;
                out.extend(emit_box_full_state(b));
            }
            out.push("SYSTEM_MSG:STANDBY_RESTORED".to_string());
        } else if let Some(rest) = cmd.strip_prefix("HIGHLIGHT_WINNER:") {
            let parts: Vec<&str> = rest.split(':').collect();
            if let Ok(winner_id) = parts[0].parse::<u8>() {
                let c = parts
                    .get(1)
                    .and_then(|s| parse_rgb(s))
                    .unwrap_or(RgbColor::new(0, 255, 0));
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    if b.box_id == winner_id {
                        b.locked = false;
                        b.soft_locked = false;
                        b.r = c.r;
                        b.g = c.g;
                        b.b = c.b;
                        b.anim_mode = AnimationMode::Pulse;
                    } else {
                        b.locked = true;
                        b.soft_locked = true;
                        b.r = 50;
                        b.g = 0;
                        b.b = 0;
                        b.anim_mode = AnimationMode::Still;
                    }
                    out.extend(emit_box_full_state(b));
                }
                out.push(format!("SYSTEM_MSG:WINNER_HIGHLIGHTED:{winner_id}"));
            }
        } else if let Some(rest) = cmd.strip_prefix("SOLO_ACTIVE:") {
            let parts: Vec<&str> = rest.split(':').collect();
            if parts.len() >= 3 {
                if let (Ok(active_id), Some(c), Some(anim)) = (
                    parts[0].parse::<u8>(),
                    parse_rgb(parts[1]),
                    AnimationMode::from_firmware_str(parts[2]),
                ) {
                    for b in self.boxes.values_mut().filter(|b| b.active) {
                        if b.box_id == active_id {
                            b.locked = false;
                            b.soft_locked = false;
                            b.r = c.r;
                            b.g = c.g;
                            b.b = c.b;
                            b.anim_mode = anim;
                        } else {
                            b.locked = true;
                            b.soft_locked = true;
                            b.r = 0;
                            b.g = 0;
                            b.b = 0;
                            b.anim_mode = AnimationMode::Still;
                        }
                        out.extend(emit_box_full_state(b));
                    }
                    out.push(format!("SYSTEM_MSG:SOLO_ACTIVE:{active_id}"));
                }
            }
        } else if let Some(id_s) = cmd.strip_prefix("PROBE:") {
            if let Ok(probe_id) = id_s.trim().parse::<u8>() {
                if !self.is_probing {
                    self.save_backup();
                    self.is_probing = true;
                }
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    if b.box_id == probe_id {
                        b.locked = false;
                        b.soft_locked = false;
                        b.r = 255;
                        b.g = 255;
                        b.b = 255;
                        b.anim_mode = AnimationMode::Circle;
                    } else {
                        b.locked = true;
                        b.soft_locked = true;
                        b.r = 0;
                        b.g = 0;
                        b.b = 0;
                        b.anim_mode = AnimationMode::Still;
                    }
                    out.extend(emit_box_full_state(b));
                }
                out.push(format!("SYSTEM_MSG:PROBE_ACTIVE:{probe_id}"));
            }
        } else if cmd == "UNPROBE" {
            if self.is_probing {
                self.is_probing = false;
                out.extend(self.restore_backup());
                out.push("SYSTEM_MSG:PROBE_RESTORED".to_string());
            }
        } else if let Some(id_s) = cmd.strip_prefix("LOCK:") {
            if let Ok(id) = id_s.trim().parse::<u8>() {
                if (1..=MAX_DEVICES).contains(&id) {
                    let b = self.ensure_slot(id);
                    b.locked = true;
                    b.soft_locked = false;
                    if b.active {
                        out.push(format!("BOX_ID:{id}:STATUS:LOCKED"));
                    }
                }
            }
        } else if cmd == "LOCK_ALL" {
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = true;
                b.soft_locked = false;
                out.push(format!("BOX_ID:{}:STATUS:LOCKED", b.box_id));
            }
        } else if let Some(id_s) = cmd.strip_prefix("LOCK_OTHERS:") {
            if let Ok(except_id) = id_s.trim().parse::<u8>() {
                for b in self.boxes.values_mut().filter(|b| b.active && b.box_id != except_id) {
                    b.locked = true;
                    b.soft_locked = false;
                    out.push(format!("BOX_ID:{}:STATUS:LOCKED", b.box_id));
                }
            }
        } else if let Some(id_s) = cmd.strip_prefix("UNLOCK:") {
            if let Ok(id) = id_s.trim().parse::<u8>() {
                if let Some(b) = self.boxes.get_mut(&id).filter(|b| b.active) {
                    b.locked = false;
                    b.soft_locked = false;
                    out.push(format!("BOX_ID:{id}:STATUS:IDLE"));
                }
            }
        } else if cmd == "UNLOCK_ALL" {
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.locked = false;
                b.soft_locked = false;
                out.push(format!("BOX_ID:{}:STATUS:IDLE", b.box_id));
            }
        } else if let Some(id_s) = cmd.strip_prefix("UNREGISTER:") {
            if let Ok(id) = id_s.trim().parse::<u8>() {
                if let Some(b) = self.boxes.get_mut(&id) {
                    b.active = false;
                    out.push(format!("BOX_ID:{id}:STATUS:UNREGISTERED"));
                    out.push(format!("SYSTEM_MSG:Unregistered Box ID {id}"));
                }
            }
        } else if cmd == "LIST_DEVICES" {
            out.push("SYSTEM_MSG:HUB_FW:2.1".to_string());
            let active: Vec<&VirtualBox> = self.boxes.values().filter(|b| b.active).collect();
            if active.is_empty() {
                out.push("SYSTEM_MSG:No active devices in registry.".to_string());
            } else {
                for b in active {
                    out.extend(emit_box_full_state(b));
                }
            }
        } else if cmd == "RESET_ALL" || cmd == "CLEAR_DEVICES" {
            for b in self.boxes.values_mut().filter(|b| b.active) {
                b.active = false;
                out.push(format!("BOX_ID:{}:STATUS:UNREGISTERED", b.box_id));
            }
            out.push(
                "SYSTEM_MSG:All devices reset and NVS cleared. Devices will re-register on next ping."
                    .to_string(),
            );
        } else if cmd == "SLEEP_ALL" {
            out.push("SYSTEM_MSG:SLEEP_ALL_SENT".to_string());
        } else if let Some(id_s) = cmd.strip_prefix("SLEEP:") {
            if let Ok(id) = id_s.trim().parse::<u8>() {
                if self.boxes.get(&id).is_some_and(|b| b.active) {
                    out.push(format!("SYSTEM_MSG:SLEEP_SENT:{id}"));
                }
            }
        } else if let Some(rest) = cmd.strip_prefix("SET_SLEEP_TIMEOUT:") {
            if let Some((id_s, min_s)) = rest.split_once(':') {
                if let (Ok(id), Ok(min)) = (id_s.parse::<u8>(), min_s.parse::<u8>()) {
                    let b = self.ensure_slot(id);
                    b.sleep_timeout_min = min;
                    out.push(format!("SYSTEM_MSG:SLEEP_TIMEOUT:{id}:{min}"));
                }
            } else if let Ok(min) = rest.parse::<u8>() {
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    b.sleep_timeout_min = min;
                }
                out.push(format!("SYSTEM_MSG:SLEEP_TIMEOUT_ALL:{min}"));
            }
        } else if let Some(id_s) = cmd.strip_prefix("ENTER_OTA:") {
            if let Ok(id) = id_s.trim().parse::<u8>() {
                if self.boxes.get(&id).is_some_and(|b| b.active) {
                    out.push(format!("SYSTEM_MSG:ENTER_OTA_SENT:{id}"));
                }
            }
        } else if cmd == "ENTER_HUB_OTA" {
            out.push("SYSTEM_MSG:ENTER_HUB_OTA:QuestHub-Receiver".to_string());
        } else if let Some(rest) = cmd.strip_prefix("SET_BRIGHTNESS:") {
            if let Some((id_s, val_s)) = rest.split_once(':') {
                if let (Ok(id), Ok(brt)) = (id_s.parse::<u8>(), val_s.parse::<u8>()) {
                    let b = self.ensure_slot(id);
                    b.brightness = brt.max(1);
                    out.push(format!("SYSTEM_MSG:BRIGHTNESS:{id}:{}", b.brightness));
                }
            } else if let Ok(brt) = rest.parse::<u8>() {
                let brt = brt.max(1);
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    b.brightness = brt;
                }
                out.push(format!("SYSTEM_MSG:BRIGHTNESS_ALL:{brt}"));
            }
        } else if let Some(val_s) = cmd.strip_prefix("SET_PARAM_ALL:") {
            if let Ok(param) = val_s.parse::<u8>() {
                for b in self.boxes.values_mut().filter(|b| b.active) {
                    b.anim_param = param;
                }
                out.push(format!("SYSTEM_MSG:PARAM_ALL:{param}"));
            }
        } else if let Some(rest) = cmd.strip_prefix("SET_PARAM:") {
            if let Some((id_s, val_s)) = rest.split_once(':') {
                if let (Ok(id), Ok(param)) = (id_s.parse::<u8>(), val_s.parse::<u8>()) {
                    let b = self.ensure_slot(id);
                    b.anim_param = param;
                    out.push(format!("SYSTEM_MSG:PARAM:{id}:{param}"));
                }
            }
        } else if cmd == "HUB_INFO" {
            out.push("SYSTEM_MSG:HUB_FW:3.0".to_string());
            out.push(self.hub_radio_line());
        } else if let Some(ch_str) = cmd.strip_prefix("SET_CHANNEL:") {
            if let Ok(ch) = ch_str.trim().parse::<u8>() {
                if (1..=11).contains(&ch) {
                    self.hub_channel = ch;
                    out.push(self.hub_radio_line());
                }
            }
        } else if cmd == "SCAN_CHANNEL" {
            self.hub_channel = match self.hub_channel {
                1 => 6,
                6 => 11,
                _ => 1,
            };
            out.push(self.hub_radio_line());
        } else if cmd == "PAIR_MODE:OPEN" {
            self.pairing_open = true;
            out.push(self.hub_radio_line());
        } else if cmd == "PAIR_MODE:LOCKED" {
            self.pairing_open = false;
            out.push(self.hub_radio_line());
        } else if let Some(rest) = cmd.strip_prefix("QL_TX:") {
            let mut parts = rest.splitn(3, ':');
            if let (Some(id_s), Some(_type_s), Some(hex_s)) =
                (parts.next(), parts.next(), parts.next())
            {
                if let Ok(id) = id_s.trim().parse::<u8>() {
                    out.extend(self.execute_ql_tx(id, hex_s));
                }
            }
        } else if let Some(rest) = cmd.strip_prefix("QL_SYS:") {
            let mut parts = rest.splitn(3, ':');
            if let (Some(id_s), Some(op_s)) = (parts.next(), parts.next()) {
                if let Ok(id) = id_s.trim().parse::<u8>() {
                    if op_s.trim().eq_ignore_ascii_case("UNPAIR") {
                        self.bombs.remove(&id);
                        self.quest_boxes.remove(&id);
                        out.push(format!("BOX_ID:{id}:STATUS:UNREGISTERED"));
                    }
                    out.push(format!("SYSTEM_MSG:QL_SYS_SENT:{id}:{}", op_s.trim()));
                }
            }
        } else if cmd.starts_with("FLASH:") {
            // Mirror firmware/receiver/src/serial_protocol.cpp: silent on Serial/BLE
        }

        out
    }

    pub fn apply_command(&mut self, cmd: &ClientCommand) -> Option<Vec<String>> {
        crate::codec::encode_hub_command(cmd)
            .ok()
            .flatten()
            .map(|line| self.execute_ascii_line(&line))
    }
}

fn emit_box_full_state(b: &VirtualBox) -> Vec<String> {
    vec![
        format!(
            "BOX_ID:{}:STATUS:{}",
            b.box_id,
            if b.locked { "LOCKED" } else { "IDLE" }
        ),
        format!("BOX_ID:{}:COLOR:{},{},{}", b.box_id, b.r, b.g, b.b),
        format!("BOX_ID:{}:ANIM:{}", b.box_id, b.anim_mode.as_firmware_str()),
    ]
}

fn parse_rgb(csv: &str) -> Option<RgbColor> {
    let mut parts = csv.split(',');
    let r = parts.next()?.trim().parse::<u8>().ok()?;
    let g = parts.next()?.trim().parse::<u8>().ok()?;
    let b = parts.next()?.trim().parse::<u8>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some(RgbColor::new(r, g, b))
}

fn emit_quest_box_card_list(id: u8, cards: &[(String, String, u8)]) -> Vec<String> {
    if cards.is_empty() {
        return vec![format!(
            "QL_RX:{id}:3:{:02X}:{:02X}:{}",
            wire_v2::QUEST_MSG_DEV_STATE,
            wire_v2::QBOX_FLAG_RFID_CARD_ENTRY,
            wire_v2::encode_quest_box_rfid_card_entry(0, 0, None)
        )];
    }
    let total = cards.len().min(255) as u8;
    cards
        .iter()
        .take(total as usize)
        .enumerate()
        .map(|(idx, (uid, label, lock_mask))| {
            let card = quest_driver_protocol::QuestBoxRfidCard {
                uid: uid.clone(),
                label: label.clone(),
                lock_mask: *lock_mask,
            };
            format!(
                "QL_RX:{id}:3:{:02X}:{:02X}:{}",
                wire_v2::QUEST_MSG_DEV_STATE,
                wire_v2::QBOX_FLAG_RFID_CARD_ENTRY,
                wire_v2::encode_quest_box_rfid_card_entry(idx as u8, total, Some(&card))
            )
        })
        .collect()
}

fn parse_lock_flag(token: &str) -> bool {
    matches!(
        token.trim().to_ascii_uppercase().as_str(),
        "1" | "LOCK" | "LOCKED" | "TRUE"
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::registry::DeviceRegistry;
    use quest_driver_protocol::ServerMessage;
    use std::time::Instant;

    #[test]
    fn simulator_preserves_standby_across_stage_pause_and_probe() {
        let (mut sim, init_lines) = VirtualHubSimulator::new(4);
        let mut reg = DeviceRegistry::default();
        let now = Instant::now();
        for l in &init_lines {
            reg.apply_hub_line(l, 100, now);
        }
        assert_eq!(reg.snapshot_devices().len(), 4);
        let orig_color = reg.get(1).unwrap().color;

        // Stage ready changes transient color/anim without touching standby
        for l in sim.execute_ascii_line("STAGE_READY:255,0,0") {
            reg.apply_hub_line(&l, 200, now);
        }
        assert_eq!(reg.get(1).unwrap().color, RgbColor::new(255, 0, 0));

        // Pause -> Resume restores Stage Ready color
        reg.record_command_sent(&ClientCommand::PauseAll, now);
        for l in sim.execute_ascii_line("PAUSE_ALL") {
            reg.apply_hub_line(&l, 300, now);
        }
        assert!(reg.paused);
        for l in sim.execute_ascii_line("RESUME_ALL") {
            reg.apply_hub_line(&l, 400, now);
        }
        assert!(!reg.paused);
        assert_eq!(reg.get(1).unwrap().color, RgbColor::new(255, 0, 0));

        // Restore standby recovers original standby color
        for l in sim.execute_ascii_line("RESTORE_STANDBY") {
            reg.apply_hub_line(&l, 500, now);
        }
        assert_eq!(reg.get(1).unwrap().color, orig_color);
        assert_eq!(reg.get(1).unwrap().animation, AnimationMode::Breathing);

        // Locked box press emits button_locked_attempt
        reg.record_command_sent(&ClientCommand::Lock { box_id: 2 }, now);
        for l in sim.execute_ascii_line("LOCK:2") {
            reg.apply_hub_line(&l, 600, now);
        }
        let press_lines = sim.emulate_event(2, EmulateEventKind::Pressed).unwrap();
        for l in press_lines {
            reg.apply_hub_line(&l, 700, now);
        }
        assert!(matches!(
            reg.flush_pending_locked_attempt(),
            Some(ServerMessage::ButtonLockedAttempt { box_id: 2, .. })
        ));
    }
}
