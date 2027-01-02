//! Binary payload encoders/decoders matching `firmware/libs/quest_link/src/quest_wire.h`
//! byte-for-byte (little-endian packed structs).

use quest_driver_protocol::{
    BombEventKind, BombGameState, QuestBoxLedMode, QuestBoxRfidCard, QuestBoxRfidScan,
    QuestBoxState, RgbColor, ToyBombState,
};

pub const QUEST_MSG_DEV_CMD: u8 = 0x10;
pub const QUEST_MSG_DEV_EVENT: u8 = 0x11;
pub const QUEST_MSG_DEV_STATE: u8 = 0x12;

pub const QUEST_CAP_BUTTON: u16 = 0x0001;
pub const QUEST_CAP_RGB_LED: u16 = 0x0002;
pub const QUEST_CAP_DEEP_SLEEP: u16 = 0x0004;
pub const QUEST_CAP_OTA: u16 = 0x0008;
pub const QUEST_CAP_COUNTDOWN: u16 = 0x0010;
pub const QUEST_CAP_LOCKS: u16 = 0x0020;
pub const QUEST_CAP_MOTOR: u16 = 0x0040;
pub const QUEST_CAP_RFID: u16 = 0x0080;

pub const BOMB_CMD_SET_TIME: u8 = 1;
pub const BOMB_CMD_START: u8 = 2;
pub const BOMB_CMD_STOP: u8 = 3;
pub const BOMB_CMD_RESET: u8 = 4;
pub const BOMB_CMD_GET_STATUS: u8 = 5;

pub const QBOX_CMD_GET_STATUS: u8 = 1;
pub const QBOX_CMD_UNLOCK_PULSE: u8 = 2;
pub const QBOX_CMD_UNLOCK_SEQ: u8 = 3;
pub const QBOX_CMD_LOCK_ALL: u8 = 4;
pub const QBOX_CMD_MOTOR_HOME: u8 = 5;
pub const QBOX_CMD_MOTOR_MOVE: u8 = 6;
pub const QBOX_CMD_MOTOR_MOVE_TO: u8 = 7;
pub const QBOX_CMD_MOTOR_STOP: u8 = 8;
pub const QBOX_CMD_SET_LED: u8 = 9;
pub const QBOX_CMD_RFID_SET_AUTO_UNLOCK: u8 = 10;
pub const QBOX_CMD_RFID_UPSERT_CARD: u8 = 11;
pub const QBOX_CMD_RFID_DELETE_CARD: u8 = 12;
pub const QBOX_CMD_RFID_RESET_CARDS: u8 = 13;
pub const QBOX_CMD_RFID_LIST_CARDS: u8 = 14;

pub const QBOX_FLAG_RFID_CARD_ENTRY: u8 = 0x10;

pub const QBOX_STATE_SEQ_RUNNING: u8 = 0x01;
pub const QBOX_STATE_CALIBRATED: u8 = 0x02;
pub const QBOX_STATE_HOMING: u8 = 0x04;
pub const QBOX_STATE_MOVING: u8 = 0x08;
pub const QBOX_STATE_LIMIT_SWITCH: u8 = 0x10;
pub const QBOX_STATE_RFID_AUTO_UNLOCK: u8 = 0x20;

fn to_hex_upper(bytes: &[u8]) -> String {
    hex::encode_upper(bytes)
}

fn c_str_from_fixed(bytes: &[u8]) -> String {
    let end = bytes.iter().position(|&b| b == 0).unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).trim().to_string()
}

fn write_fixed_c_str(dst: &mut [u8], s: &str) {
    let max_copy = dst.len().saturating_sub(1);
    let src = s.as_bytes();
    let n = src.len().min(max_copy);
    dst[..n].copy_from_slice(&src[..n]);
}

// --- ToyBomb (QuestBombCmdPayload: 3B, QuestBombStatePayload: 8B) ---

pub fn encode_bomb_cmd(op: u8, duration_sec: u16) -> String {
    let mut buf = [0u8; 3];
    buf[0] = op;
    buf[1..3].copy_from_slice(&duration_sec.to_le_bytes());
    to_hex_upper(&buf)
}

pub fn decode_bomb_state(bytes: &[u8]) -> Option<(BombEventKind, ToyBombState)> {
    if bytes.len() < 8 {
        return None;
    }
    let event = BombEventKind::from_wire(bytes[0]);
    let state = BombGameState::from_wire(bytes[1]);
    let duration_sec = u16::from_le_bytes([bytes[2], bytes[3]]);
    let remaining_sec = u16::from_le_bytes([bytes[4], bytes[5]]);
    let wire_real_intact = bytes[6] != 0;
    let wire_fake_intact = bytes[7] != 0;
    Some((
        event,
        ToyBombState {
            state,
            duration_sec,
            remaining_sec,
            wire_real_intact,
            wire_fake_intact,
        },
    ))
}

pub fn encode_bomb_state(event: BombEventKind, state: &ToyBombState) -> String {
    let mut buf = [0u8; 8];
    buf[0] = event.to_wire();
    buf[1] = state.state.to_wire();
    buf[2..4].copy_from_slice(&state.duration_sec.to_le_bytes());
    buf[4..6].copy_from_slice(&state.remaining_sec.to_le_bytes());
    buf[6] = u8::from(state.wire_real_intact);
    buf[7] = u8::from(state.wire_fake_intact);
    to_hex_upper(&buf)
}

// --- QuestBox RFID UID helpers ---

pub fn parse_uid_hex(uid: &str) -> Result<([u8; 7], u8), String> {
    let compact: String = uid
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ':' && *c != '-')
        .collect();
    let decoded = hex::decode(&compact).map_err(|e| format!("Invalid RFID UID hex: {e}"))?;
    if decoded.len() != 4 && decoded.len() != 7 {
        return Err(format!(
            "RFID UID must be 4 or 7 bytes (got {} bytes)",
            decoded.len()
        ));
    }
    let mut out = [0u8; 7];
    out[..decoded.len()].copy_from_slice(&decoded);
    Ok((out, decoded.len() as u8))
}

pub fn format_uid_hex(uid: &[u8], len: u8) -> String {
    let n = (len as usize).min(uid.len()).min(7);
    uid[..n]
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(" ")
}

// --- QuestBox Commands ---

pub fn encode_quest_box_op(op: u8) -> String {
    to_hex_upper(&[op])
}

pub fn encode_quest_box_unlock_pulse(mask: u8, duration_ms: u16) -> String {
    let mut buf = [0u8; 4];
    buf[0] = QBOX_CMD_UNLOCK_PULSE;
    buf[1] = mask;
    buf[2..4].copy_from_slice(&duration_ms.to_le_bytes());
    to_hex_upper(&buf)
}

pub fn encode_quest_box_unlock_seq(mask: u8, pulse_ms: u16, interval_ms: u16) -> String {
    let mut buf = [0u8; 6];
    buf[0] = QBOX_CMD_UNLOCK_SEQ;
    buf[1] = mask;
    buf[2..4].copy_from_slice(&pulse_ms.to_le_bytes());
    buf[4..6].copy_from_slice(&interval_ms.to_le_bytes());
    to_hex_upper(&buf)
}

pub fn encode_quest_box_motor(op: u8, value: i32) -> String {
    let mut buf = [0u8; 5];
    buf[0] = op;
    buf[1..5].copy_from_slice(&value.to_le_bytes());
    to_hex_upper(&buf)
}

pub fn encode_quest_box_led(mode: QuestBoxLedMode, color: RgbColor, duration_ms: u16) -> String {
    let mut buf = [0u8; 7];
    buf[0] = QBOX_CMD_SET_LED;
    buf[1] = mode.to_wire();
    buf[2] = color.r;
    buf[3] = color.g;
    buf[4] = color.b;
    buf[5..7].copy_from_slice(&duration_ms.to_le_bytes());
    to_hex_upper(&buf)
}

pub fn encode_quest_box_rfid_auto(enabled: bool) -> String {
    to_hex_upper(&[QBOX_CMD_RFID_SET_AUTO_UNLOCK, u8::from(enabled)])
}

pub fn encode_quest_box_rfid_upsert(
    uid: &str,
    label: &str,
    lock_mask: u8,
) -> Result<String, String> {
    let (uid_bytes, uid_len) = parse_uid_hex(uid)?;
    let mut buf = [0u8; 26];
    buf[0] = QBOX_CMD_RFID_UPSERT_CARD;
    buf[1] = uid_len;
    buf[2..9].copy_from_slice(&uid_bytes);
    buf[9] = lock_mask;
    write_fixed_c_str(&mut buf[10..26], label);
    Ok(to_hex_upper(&buf))
}

pub fn encode_quest_box_rfid_delete(uid: &str) -> Result<String, String> {
    let (uid_bytes, uid_len) = parse_uid_hex(uid)?;
    let mut buf = [0u8; 9];
    buf[0] = QBOX_CMD_RFID_DELETE_CARD;
    buf[1] = uid_len;
    buf[2..9].copy_from_slice(&uid_bytes);
    Ok(to_hex_upper(&buf))
}

// --- QuestBox State & Events (12B / 26B) ---

pub fn decode_quest_box_state(bytes: &[u8]) -> Option<QuestBoxState> {
    if bytes.len() < 12 {
        return None;
    }
    let flags = bytes[2];
    Some(QuestBoxState {
        locks_energized_mask: bytes[0],
        locks_cooldown_mask: bytes[1],
        sequence_running: (flags & QBOX_STATE_SEQ_RUNNING) != 0,
        motor_calibrated: (flags & QBOX_STATE_CALIBRATED) != 0,
        motor_homing: (flags & QBOX_STATE_HOMING) != 0,
        motor_moving: (flags & QBOX_STATE_MOVING) != 0,
        limit_switch: (flags & QBOX_STATE_LIMIT_SWITCH) != 0,
        rfid_auto_unlock: (flags & QBOX_STATE_RFID_AUTO_UNLOCK) != 0,
        led_mode: QuestBoxLedMode::from_wire(bytes[3]),
        motor_pos: i32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]),
        card_count: bytes[8],
        led_color: RgbColor::new(bytes[9], bytes[10], bytes[11]),
        last_rfid: None,
        cards: Vec::new(),
    })
}

pub fn encode_quest_box_state(state: &QuestBoxState) -> String {
    let mut buf = [0u8; 12];
    buf[0] = state.locks_energized_mask;
    buf[1] = state.locks_cooldown_mask;
    let mut flags = 0u8;
    if state.sequence_running {
        flags |= QBOX_STATE_SEQ_RUNNING;
    }
    if state.motor_calibrated {
        flags |= QBOX_STATE_CALIBRATED;
    }
    if state.motor_homing {
        flags |= QBOX_STATE_HOMING;
    }
    if state.motor_moving {
        flags |= QBOX_STATE_MOVING;
    }
    if state.limit_switch {
        flags |= QBOX_STATE_LIMIT_SWITCH;
    }
    if state.rfid_auto_unlock {
        flags |= QBOX_STATE_RFID_AUTO_UNLOCK;
    }
    buf[2] = flags;
    buf[3] = state.led_mode.to_wire();
    buf[4..8].copy_from_slice(&state.motor_pos.to_le_bytes());
    buf[8] = state.card_count;
    buf[9] = state.led_color.r;
    buf[10] = state.led_color.g;
    buf[11] = state.led_color.b;
    to_hex_upper(&buf)
}

pub fn decode_quest_box_rfid_card_entry(
    bytes: &[u8],
) -> Option<(u8, u8, Option<QuestBoxRfidCard>)> {
    if bytes.len() < 27 {
        return None;
    }
    let index = bytes[0];
    let total = bytes[1];
    if total == 0 {
        return Some((index, total, None));
    }
    let uid_len = bytes[2].min(7);
    let uid = format_uid_hex(&bytes[3..10], uid_len);
    let lock_mask = bytes[10];
    let label = c_str_from_fixed(&bytes[11..27]);
    Some((
        index,
        total,
        Some(QuestBoxRfidCard {
            uid,
            label,
            lock_mask,
        }),
    ))
}

pub fn encode_quest_box_rfid_card_entry(
    index: u8,
    total: u8,
    card: Option<&QuestBoxRfidCard>,
) -> String {
    let mut buf = [0u8; 27];
    buf[0] = index;
    buf[1] = total;
    if let Some(c) = card {
        if let Ok((uid_bytes, uid_len)) = parse_uid_hex(&c.uid) {
            buf[2] = uid_len;
            buf[3..10].copy_from_slice(&uid_bytes);
        }
        buf[10] = c.lock_mask;
        write_fixed_c_str(&mut buf[11..27], &c.label);
    }
    to_hex_upper(&buf)
}

pub fn decode_quest_box_rfid_event(bytes: &[u8]) -> Option<QuestBoxRfidScan> {
    if bytes.len() < 26 {
        return None;
    }
    let uid_len = bytes[0].min(7);
    let uid = format_uid_hex(&bytes[1..8], uid_len);
    let authorized = bytes[8] != 0;
    let lock_mask = bytes[9];
    let label = c_str_from_fixed(&bytes[10..26]);
    Some(QuestBoxRfidScan {
        uid,
        label,
        authorized,
        lock_mask,
    })
}

pub fn encode_quest_box_rfid_event(scan: &QuestBoxRfidScan) -> String {
    let mut buf = [0u8; 26];
    if let Ok((uid_bytes, uid_len)) = parse_uid_hex(&scan.uid) {
        buf[0] = uid_len;
        buf[1..8].copy_from_slice(&uid_bytes);
    }
    buf[8] = u8::from(scan.authorized);
    buf[9] = scan.lock_mask;
    write_fixed_c_str(&mut buf[10..26], &scan.label);
    to_hex_upper(&buf)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bomb_state_roundtrips_with_exact_8_bytes() {
        let st = ToyBombState {
            state: BombGameState::Running,
            duration_sec: 180,
            remaining_sec: 95,
            wire_real_intact: true,
            wire_fake_intact: false,
        };
        let hx = encode_bomb_state(BombEventKind::Armed, &st);
        assert_eq!(hx.len(), 16);
        let (evt, decoded) = decode_bomb_state(&hex::decode(&hx).unwrap()).unwrap();
        assert_eq!(evt, BombEventKind::Armed);
        assert_eq!(decoded, st);
    }

    #[test]
    fn quest_box_state_and_rfid_roundtrip_with_exact_sizes() {
        let st = QuestBoxState {
            locks_energized_mask: 0b0000_0101,
            locks_cooldown_mask: 0b0000_0010,
            sequence_running: true,
            motor_pos: 12_345,
            motor_calibrated: true,
            motor_homing: false,
            motor_moving: true,
            limit_switch: false,
            rfid_auto_unlock: false,
            led_mode: QuestBoxLedMode::Solid,
            led_color: RgbColor::new(10, 200, 120),
            card_count: 3,
            last_rfid: None,
            cards: Vec::new(),
        };
        let hx = encode_quest_box_state(&st);
        assert_eq!(hx.len(), 24);
        assert_eq!(decode_quest_box_state(&hex::decode(&hx).unwrap()).unwrap(), st);

        let scan = QuestBoxRfidScan {
            uid: "04 A1 B2 C3".to_string(),
            label: "Master Key".to_string(),
            authorized: true,
            lock_mask: 0x05,
        };
        let rhx = encode_quest_box_rfid_event(&scan);
        assert_eq!(rhx.len(), 52);
        assert_eq!(
            decode_quest_box_rfid_event(&hex::decode(&rhx).unwrap()).unwrap(),
            scan
        );

        let card = QuestBoxRfidCard {
            uid: "04 A1 B2 C3".to_string(),
            label: "Master".to_string(),
            lock_mask: 0x05,
        };
        let chx = encode_quest_box_rfid_card_entry(0, 1, Some(&card));
        assert_eq!(chx.len(), 54);
        assert_eq!(
            decode_quest_box_rfid_card_entry(&hex::decode(&chx).unwrap()).unwrap(),
            (0, 1, Some(card))
        );
        let ehx = encode_quest_box_rfid_card_entry(0, 0, None);
        assert_eq!(ehx.len(), 54);
        assert_eq!(
            decode_quest_box_rfid_card_entry(&hex::decode(&ehx).unwrap()).unwrap(),
            (0, 0, None)
        );
    }

    #[test]
    fn quest_box_cmd_hex_lengths_match_quest_wire_h() {
        assert_eq!(encode_bomb_cmd(BOMB_CMD_SET_TIME, 180).len(), 6);
        assert_eq!(encode_quest_box_unlock_pulse(0x03, 500).len(), 8);
        assert_eq!(encode_quest_box_unlock_seq(0xFF, 500, 200).len(), 12);
        assert_eq!(encode_quest_box_motor(QBOX_CMD_MOTOR_MOVE_TO, 21200).len(), 10);
        assert_eq!(
            encode_quest_box_led(QuestBoxLedMode::Solid, RgbColor::new(1, 2, 3), 0).len(),
            14
        );
        assert_eq!(encode_quest_box_rfid_auto(true).len(), 4);
        assert_eq!(
            encode_quest_box_rfid_upsert("DE AD BE EF", "Key 1", 0x01)
                .unwrap()
                .len(),
            52
        );
        assert_eq!(encode_quest_box_rfid_delete("04112233445566").unwrap().len(), 18);
    }
}
