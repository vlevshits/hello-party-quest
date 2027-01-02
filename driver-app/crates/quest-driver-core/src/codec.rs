use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceKind, DeviceSource, ErrorCode,
    QuestBoxLedMode, RgbColor, CMD_MAX_PAYLOAD_BYTES, MAX_DEVICES,
};

use crate::wire_v2;

/// Validates a firmware box ID (`1..=10`).
pub fn validate_box_id(box_id: u8) -> Result<u8, (ErrorCode, String)> {
    if (1..=MAX_DEVICES).contains(&box_id) {
        Ok(box_id)
    } else {
        Err((
            ErrorCode::InvalidBoxId,
            format!("box_id {box_id} is outside valid range 1..={MAX_DEVICES}"),
        ))
    }
}

/// Validates and strips an optional single trailing `\n` from a raw Hub command line.
pub fn validate_raw_line(raw: &str) -> Result<String, (ErrorCode, String)> {
    let trimmed = raw.strip_suffix('\n').unwrap_or(raw);
    if trimmed.is_empty() {
        return Err((
            ErrorCode::InvalidParams,
            "raw_command line must not be empty".to_string(),
        ));
    }
    if trimmed.contains('\n') || trimmed.contains('\r') || trimmed.contains('\0') {
        return Err((
            ErrorCode::InvalidParams,
            "raw_command line must not contain CR, LF, or NUL bytes".to_string(),
        ));
    }
    if trimmed.len() > CMD_MAX_PAYLOAD_BYTES {
        return Err((
            ErrorCode::PayloadTooLarge,
            format!(
                "raw_command line length {} exceeds Hub limit of {CMD_MAX_PAYLOAD_BYTES} bytes",
                trimmed.len()
            ),
        ));
    }
    Ok(trimmed.to_string())
}

/// Encodes a hardware `ClientCommand` into an exact Receiver Hub v2 ASCII command line
/// (without trailing `\n`), enforcing all firmware parameter bounds and the 127-byte limit.
pub fn encode_hub_command(cmd: &ClientCommand) -> Result<Option<String>, (ErrorCode, String)> {
    let line = match cmd {
        ClientCommand::Hello { .. }
        | ClientCommand::Ping
        | ClientCommand::GetState
        | ClientCommand::ClaimControl { .. }
        | ClientCommand::ReleaseControl { .. }
        | ClientCommand::EmulateEvent { .. }
        | ClientCommand::EmulateBombWireCut { .. }
        | ClientCommand::EmulateQuestBoxRfid { .. } => return Ok(None),

        ClientCommand::ConfigBox {
            box_id,
            color,
            animation,
            locked,
        } => {
            let id = validate_box_id(*box_id)?;
            match locked {
                Some(l) => format!(
                    "CONFIG_BOX:{id}:{},{},{}:{}:{}",
                    color.r,
                    color.g,
                    color.b,
                    animation.as_firmware_str(),
                    u8::from(*l)
                ),
                None => format!(
                    "CONFIG_BOX:{id}:{},{},{}:{}",
                    color.r,
                    color.g,
                    color.b,
                    animation.as_firmware_str()
                ),
            }
        }
        ClientCommand::ConfigAll {
            color,
            animation,
            locked,
        } => match locked {
            Some(l) => format!(
                "CONFIG_ALL:{},{},{}:{}:{}",
                color.r,
                color.g,
                color.b,
                animation.as_firmware_str(),
                u8::from(*l)
            ),
            None => format!(
                "CONFIG_ALL:{},{},{}:{}",
                color.r,
                color.g,
                color.b,
                animation.as_firmware_str()
            ),
        },
        ClientCommand::SetColor {
            box_id,
            color,
            animation,
        } => {
            let id = validate_box_id(*box_id)?;
            match animation {
                Some(anim) => format!(
                    "SET_COLOR:{id}:{},{},{}:{}",
                    color.r,
                    color.g,
                    color.b,
                    anim.as_firmware_str()
                ),
                None => format!("SET_COLOR:{id}:{},{},{}", color.r, color.g, color.b),
            }
        }
        ClientCommand::SetAnimation { box_id, animation } => {
            let id = validate_box_id(*box_id)?;
            format!("SET_ANIM:{id}:{}", animation.as_firmware_str())
        }
        ClientCommand::SetAnimationAll { animation } => {
            format!("SET_ANIM_ALL:{}", animation.as_firmware_str())
        }
        ClientCommand::SetBrightness { brightness, box_id } => {
            if *brightness == 0 {
                return Err((
                    ErrorCode::InvalidParams,
                    "brightness must be within 1..=255".to_string(),
                ));
            }
            match box_id {
                Some(id) => {
                    let id = validate_box_id(*id)?;
                    format!("SET_BRIGHTNESS:{id}:{brightness}")
                }
                None => format!("SET_BRIGHTNESS:{brightness}"),
            }
        }
        ClientCommand::SetParam { param, box_id } => match box_id {
            Some(id) => {
                let id = validate_box_id(*id)?;
                format!("SET_PARAM:{id}:{param}")
            }
            None => format!("SET_PARAM_ALL:{param}"),
        },
        ClientCommand::Flash {
            box_id,
            color,
            duration_ms,
            repeats,
        } => {
            let id = validate_box_id(*box_id)?;
            if let Some(dur) = duration_ms {
                if !(10..=2550).contains(dur) {
                    return Err((
                        ErrorCode::InvalidParams,
                        format!("flash duration_ms {dur} must be within 10..=2550"),
                    ));
                }
            }
            if let Some(rep) = repeats {
                if !(1..=10).contains(rep) {
                    return Err((
                        ErrorCode::InvalidParams,
                        format!("flash repeats {rep} must be within 1..=10"),
                    ));
                }
            }
            match (duration_ms, repeats) {
                (None, None) => format!("FLASH:{id}:{},{},{}", color.r, color.g, color.b),
                (Some(dur), None) => format!("FLASH:{id}:{},{},{}:{dur}", color.r, color.g, color.b),
                (dur_opt, Some(rep)) => {
                    let dur = dur_opt.unwrap_or(500);
                    format!("FLASH:{id}:{},{},{}:{dur}:{rep}", color.r, color.g, color.b)
                }
            }
        }
        ClientCommand::Lock { box_id } => format!("LOCK:{}", validate_box_id(*box_id)?),
        ClientCommand::LockAll => "LOCK_ALL".to_string(),
        ClientCommand::LockOthers { except_id } => {
            format!("LOCK_OTHERS:{}", validate_box_id(*except_id)?)
        }
        ClientCommand::Unlock { box_id } => format!("UNLOCK:{}", validate_box_id(*box_id)?),
        ClientCommand::UnlockAll => "UNLOCK_ALL".to_string(),
        ClientCommand::PauseAll => "PAUSE_ALL".to_string(),
        ClientCommand::ResumeAll => "RESUME_ALL".to_string(),
        ClientCommand::StageReady { color } => match color {
            Some(c) => format!("STAGE_READY:{},{},{}", c.r, c.g, c.b),
            None => "STAGE_READY".to_string(),
        },
        ClientCommand::StageGo { color } => match color {
            Some(c) => format!("STAGE_GO:{},{},{}", c.r, c.g, c.b),
            None => "STAGE_GO".to_string(),
        },
        ClientCommand::RestoreStandby => "RESTORE_STANDBY".to_string(),
        ClientCommand::HighlightWinner { box_id, color } => {
            let id = validate_box_id(*box_id)?;
            match color {
                Some(c) => format!("HIGHLIGHT_WINNER:{id}:{},{},{}", c.r, c.g, c.b),
                None => format!("HIGHLIGHT_WINNER:{id}"),
            }
        }
        ClientCommand::SoloActive {
            box_id,
            color,
            animation,
        } => {
            let id = validate_box_id(*box_id)?;
            format!(
                "SOLO_ACTIVE:{id}:{},{},{}:{}",
                color.r,
                color.g,
                color.b,
                animation.as_firmware_str()
            )
        }
        ClientCommand::Probe { box_id } => format!("PROBE:{}", validate_box_id(*box_id)?),
        ClientCommand::Unprobe => "UNPROBE".to_string(),
        ClientCommand::Sleep { box_id } => match box_id {
            Some(id) => format!("SLEEP:{}", validate_box_id(*id)?),
            None => "SLEEP_ALL".to_string(),
        },
        ClientCommand::SetSleepTimeout { minutes, box_id } => match box_id {
            Some(id) => format!("SET_SLEEP_TIMEOUT:{}:{minutes}", validate_box_id(*id)?),
            None => format!("SET_SLEEP_TIMEOUT:{minutes}"),
        },
        ClientCommand::EnterOta { box_id } => format!("ENTER_OTA:{}", validate_box_id(*box_id)?),
        ClientCommand::EnterHubOta => "ENTER_HUB_OTA".to_string(),
        ClientCommand::ListDevices => "LIST_DEVICES".to_string(),
        ClientCommand::Unregister { box_id } => format!("UNREGISTER:{}", validate_box_id(*box_id)?),
        ClientCommand::ResetAll => "RESET_ALL".to_string(),
        ClientCommand::RawCommand { line } => validate_raw_line(line)?,
        ClientCommand::HubInfo => "HUB_INFO".to_string(),
        ClientCommand::SetChannel { channel } => {
            if !(1..=11).contains(channel) {
                return Err((
                    ErrorCode::InvalidParams,
                    format!("channel {channel} is outside valid range 1..=11"),
                ));
            }
            format!("SET_CHANNEL:{channel}")
        }
        ClientCommand::ScanChannel => "SCAN_CHANNEL".to_string(),
        ClientCommand::SetPairingMode { open } => {
            if *open {
                "PAIR_MODE:OPEN".to_string()
            } else {
                "PAIR_MODE:LOCKED".to_string()
            }
        }
        ClientCommand::IdentifyDevice { box_id } => {
            format!("QL_SYS:{}:IDENTIFY", validate_box_id(*box_id)?)
        }
        ClientCommand::UnpairDevice { box_id } => {
            format!("QL_SYS:{}:UNPAIR", validate_box_id(*box_id)?)
        }
        ClientCommand::BombSetTime {
            box_id,
            duration_sec,
        } => {
            let id = validate_box_id(*box_id)?;
            if *duration_sec == 0 {
                return Err((
                    ErrorCode::InvalidParams,
                    "duration_sec must be >= 1".to_string(),
                ));
            }
            let hex = wire_v2::encode_bomb_cmd(wire_v2::BOMB_CMD_SET_TIME, *duration_sec);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::BombStart { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_bomb_cmd(wire_v2::BOMB_CMD_START, 0);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::BombStop { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_bomb_cmd(wire_v2::BOMB_CMD_STOP, 0);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::BombReset { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_bomb_cmd(wire_v2::BOMB_CMD_RESET, 0);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::BombGetStatus { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_bomb_cmd(wire_v2::BOMB_CMD_GET_STATUS, 0);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxGetStatus { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_GET_STATUS);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxUnlockPulse {
            box_id,
            mask,
            duration_ms,
        } => {
            let id = validate_box_id(*box_id)?;
            let dur = duration_ms.unwrap_or(500).clamp(1, 800);
            let hex = wire_v2::encode_quest_box_unlock_pulse(*mask, dur);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxUnlockSequence {
            box_id,
            mask,
            pulse_ms,
            interval_ms,
        } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_unlock_seq(
                mask.unwrap_or(0xFF),
                pulse_ms.unwrap_or(500).clamp(1, 800),
                interval_ms.unwrap_or(200),
            );
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxLockAll { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_LOCK_ALL);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxMotorHome { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_MOTOR_HOME);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxMotorMove { box_id, steps } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_motor(wire_v2::QBOX_CMD_MOTOR_MOVE, *steps);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxMotorMoveTo { box_id, position } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_motor(wire_v2::QBOX_CMD_MOTOR_MOVE_TO, *position);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxMotorStop { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_MOTOR_STOP);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxSetLed {
            box_id,
            mode,
            color,
            duration_ms,
        } => {
            let id = validate_box_id(*box_id)?;
            let rgb = color.unwrap_or(RgbColor::new(0, 128, 255));
            let resolved_mode = if color.is_some() && *mode == QuestBoxLedMode::Breathe {
                QuestBoxLedMode::Solid
            } else {
                *mode
            };
            let hex =
                wire_v2::encode_quest_box_led(resolved_mode, rgb, duration_ms.unwrap_or(0));
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxRfidSetAutoUnlock { box_id, enabled } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_rfid_auto(*enabled);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxRfidUpsertCard {
            box_id,
            uid,
            label,
            lock_mask,
        } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_rfid_upsert(uid, label, *lock_mask)
                .map_err(|msg| (ErrorCode::InvalidParams, msg))?;
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxRfidDeleteCard { box_id, uid } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_rfid_delete(uid)
                .map_err(|msg| (ErrorCode::InvalidParams, msg))?;
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxRfidResetCards { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_RFID_RESET_CARDS);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
        ClientCommand::QuestBoxRfidListCards { box_id } => {
            let id = validate_box_id(*box_id)?;
            let hex = wire_v2::encode_quest_box_op(wire_v2::QBOX_CMD_RFID_LIST_CARDS);
            format!("QL_TX:{id}:{:02X}:{hex}", wire_v2::QUEST_MSG_DEV_CMD)
        }
    };

    if line.len() > CMD_MAX_PAYLOAD_BYTES {
        return Err((
            ErrorCode::PayloadTooLarge,
            format!(
                "Encoded command length {} exceeds Hub limit of {CMD_MAX_PAYLOAD_BYTES} bytes",
                line.len()
            ),
        ));
    }

    Ok(Some(line))
}

/// Decoded inbound Hub v2 telemetry line (`device_registry.cpp` / `serial_protocol.cpp`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HubLine {
    BoxStatus {
        box_id: u8,
        status: BoxStatus,
    },
    BoxConnected {
        box_id: u8,
    },
    BoxDisconnected {
        box_id: u8,
    },
    BoxColor {
        box_id: u8,
        color: RgbColor,
    },
    BoxAnim {
        box_id: u8,
        animation: AnimationMode,
    },
    BoxFirmware {
        box_id: u8,
        fw_version: String,
    },
    BoxReleased {
        box_id: u8,
    },
    BoxLongPress {
        box_id: u8,
    },
    BoxSource {
        box_id: u8,
        source: DeviceSource,
    },
    BoxName {
        box_id: u8,
        name: String,
    },
    HubFirmware {
        fw_version: String,
    },
    HubRadio {
        channel: u8,
        mac: String,
        pairing_open: bool,
    },
    DevJoin {
        box_id: u8,
        kind: DeviceKind,
        fw_version: String,
        capabilities: u16,
        name: String,
    },
    DevOnline {
        box_id: u8,
        kind: DeviceKind,
        fw_version: String,
        capabilities: u16,
        name: String,
    },
    DevInfo {
        box_id: u8,
        kind: DeviceKind,
        online: bool,
        fw_version: String,
        capabilities: u16,
        name: String,
    },
    QuestLinkRx {
        box_id: u8,
        kind: DeviceKind,
        msg_type: u8,
        flags: u8,
        payload: Vec<u8>,
    },
    PhoneApStatus {
        active: bool,
        ssid: Option<String>,
        password: Option<String>,
        ip: Option<String>,
        error: Option<String>,
    },
    SystemMsg {
        text: String,
    },
    Other(String),
}

/// Parses a single `\n`-trimmed ASCII line emitted by the Receiver Hub.
pub fn decode_hub_line(raw: &str) -> HubLine {
    let line = raw.trim();
    if let Some(rest) = line.strip_prefix("BOX_ID:") {
        let parts: Vec<&str> = rest.splitn(3, ':').collect();
        if let Some(box_id) = parts.first().and_then(|s| s.parse::<u8>().ok()) {
            if (1..=MAX_DEVICES).contains(&box_id) {
                match (parts.get(1).copied(), parts.get(2).copied()) {
                    (Some("CONNECTED"), _) => return HubLine::BoxConnected { box_id },
                    (Some("DISCONNECTED"), _) | (Some("OFFLINE"), _) => {
                        return HubLine::BoxDisconnected { box_id }
                    }
                    (Some("STATUS"), Some(st)) => {
                        let status = match st {
                            "IDLE" => Some(BoxStatus::Idle),
                            "PRESSED" => Some(BoxStatus::Pressed),
                            "LOCKED" => Some(BoxStatus::Locked),
                            "UNREGISTERED" => Some(BoxStatus::Unregistered),
                            _ => None,
                        };
                        if let Some(status) = status {
                            return HubLine::BoxStatus { box_id, status };
                        }
                    }
                    (Some("COLOR"), Some(rgb)) => {
                        if let Some(color) = parse_rgb_csv(rgb) {
                            return HubLine::BoxColor { box_id, color };
                        }
                    }
                    (Some("ANIM"), Some(anim_str)) => {
                        if let Some(animation) = AnimationMode::from_firmware_str(anim_str) {
                            return HubLine::BoxAnim { box_id, animation };
                        }
                    }
                    (Some("FW"), Some(fw)) if !fw.is_empty() => {
                        return HubLine::BoxFirmware {
                            box_id,
                            fw_version: fw.to_string(),
                        };
                    }
                    (Some("EVENT"), Some("RELEASED")) => return HubLine::BoxReleased { box_id },
                    (Some("EVENT"), Some("LONG_PRESS")) => return HubLine::BoxLongPress { box_id },
                    (Some("SOURCE"), Some(src)) => {
                        let source = match src.trim().to_ascii_uppercase().as_str() {
                            "PHONE" => DeviceSource::PhoneHub,
                            "VIRTUAL" => DeviceSource::Virtual,
                            _ => DeviceSource::Physical,
                        };
                        return HubLine::BoxSource { box_id, source };
                    }
                    (Some("NAME"), Some(name)) => {
                        return HubLine::BoxName {
                            box_id,
                            name: name.trim().to_string(),
                        };
                    }
                    _ => {}
                }
            }
        }
    } else if let Some(rest) = line.strip_prefix("DEV_JOIN:") {
        let parts: Vec<&str> = rest.splitn(5, ':').collect();
        if parts.len() >= 4 {
            if let (Ok(box_id), Ok(kind_u8)) = (parts[0].parse::<u8>(), parts[1].parse::<u8>()) {
                if (1..=MAX_DEVICES).contains(&box_id) {
                    let capabilities = u16::from_str_radix(parts[3], 16).unwrap_or(0);
                    let name = parts.get(4).copied().unwrap_or("").trim().to_string();
                    return HubLine::DevJoin {
                        box_id,
                        kind: DeviceKind::from_wire(kind_u8),
                        fw_version: parts[2].trim().to_string(),
                        capabilities,
                        name,
                    };
                }
            }
        }
    } else if let Some(rest) = line.strip_prefix("DEV_ONLINE:") {
        let parts: Vec<&str> = rest.splitn(5, ':').collect();
        if parts.len() >= 4 {
            if let (Ok(box_id), Ok(kind_u8)) = (parts[0].parse::<u8>(), parts[1].parse::<u8>()) {
                if (1..=MAX_DEVICES).contains(&box_id) {
                    let capabilities = u16::from_str_radix(parts[3], 16).unwrap_or(0);
                    let name = parts.get(4).copied().unwrap_or("").trim().to_string();
                    return HubLine::DevOnline {
                        box_id,
                        kind: DeviceKind::from_wire(kind_u8),
                        fw_version: parts[2].trim().to_string(),
                        capabilities,
                        name,
                    };
                }
            }
        }
    } else if let Some(rest) = line.strip_prefix("DEV_INFO:") {
        let parts: Vec<&str> = rest.splitn(6, ':').collect();
        if parts.len() >= 5 {
            if let (Ok(box_id), Ok(kind_u8)) = (parts[0].parse::<u8>(), parts[1].parse::<u8>()) {
                if (1..=MAX_DEVICES).contains(&box_id) {
                    let online = parts[2] == "1";
                    let capabilities = u16::from_str_radix(parts[4], 16).unwrap_or(0);
                    let name = parts.get(5).copied().unwrap_or("").trim().to_string();
                    return HubLine::DevInfo {
                        box_id,
                        kind: DeviceKind::from_wire(kind_u8),
                        online,
                        fw_version: parts[3].trim().to_string(),
                        capabilities,
                        name,
                    };
                }
            }
        }
    } else if let Some(rest) = line.strip_prefix("QL_RX:") {
        let parts: Vec<&str> = rest.splitn(5, ':').collect();
        if parts.len() == 5 {
            if let (Ok(box_id), Ok(kind_u8), Ok(msg_type), Ok(flags), Ok(payload)) = (
                parts[0].parse::<u8>(),
                parts[1].parse::<u8>(),
                u8::from_str_radix(parts[2], 16),
                u8::from_str_radix(parts[3], 16),
                hex::decode(parts[4].trim()),
            ) {
                if (1..=MAX_DEVICES).contains(&box_id) {
                    return HubLine::QuestLinkRx {
                        box_id,
                        kind: DeviceKind::from_wire(kind_u8),
                        msg_type,
                        flags,
                        payload,
                    };
                }
            }
        }
    } else if let Some(msg) = line.strip_prefix("SYSTEM_MSG:") {
        if let Some(ver) = msg.strip_prefix("HUB_FW:") {
            let trimmed = ver.trim();
            if !trimmed.is_empty() {
                return HubLine::HubFirmware {
                    fw_version: trimmed.to_string(),
                };
            }
        }
        if let Some(radio) = msg.strip_prefix("HUB_RADIO:") {
            let mut channel = 0u8;
            let mut mac = String::new();
            let mut pairing_open = true;
            if let Some((ch_part, after_ch)) = radio.split_once(":MAC=") {
                if let Some(ch_str) = ch_part.strip_prefix("CH=") {
                    channel = ch_str.trim().parse::<u8>().unwrap_or(0);
                }
                if let Some((mac_part, pair_part)) = after_ch.split_once(":PAIR=") {
                    mac = mac_part.trim().to_string();
                    pairing_open = pair_part.trim().eq_ignore_ascii_case("OPEN");
                }
            }
            if (1..=11).contains(&channel) && !mac.is_empty() {
                return HubLine::HubRadio {
                    channel,
                    mac,
                    pairing_open,
                };
            }
        }
        if msg == "PHONE_AP:OFF" {
            return HubLine::PhoneApStatus {
                active: false,
                ssid: None,
                password: None,
                ip: None,
                error: None,
            };
        }
        if let Some(err) = msg.strip_prefix("PHONE_AP:ERROR:") {
            return HubLine::PhoneApStatus {
                active: false,
                ssid: None,
                password: None,
                ip: None,
                error: Some(err.trim().to_string()),
            };
        }
        if let Some(rest) = msg.strip_prefix("PHONE_AP:ON:") {
            let parts: Vec<&str> = rest.splitn(3, ':').collect();
            if parts.len() == 3 {
                return HubLine::PhoneApStatus {
                    active: true,
                    ssid: Some(parts[0].to_string()),
                    password: Some(parts[1].to_string()),
                    ip: Some(parts[2].trim().to_string()),
                    error: None,
                };
            }
        }
        return HubLine::SystemMsg {
            text: msg.to_string(),
        };
    } else if let Some(ver) = line.strip_prefix("HUB_FW:") {
        let trimmed = ver.trim();
        if !trimmed.is_empty() {
            return HubLine::HubFirmware {
                fw_version: trimmed.to_string(),
            };
        }
    }

    HubLine::Other(line.to_string())
}

fn parse_rgb_csv(csv: &str) -> Option<RgbColor> {
    let mut parts = csv.split(',');
    let r = parts.next()?.trim().parse::<u8>().ok()?;
    let g = parts.next()?.trim().parse::<u8>().ok()?;
    let b = parts.next()?.trim().parse::<u8>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some(RgbColor::new(r, g, b))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_all_28_hardware_commands_verbatim() {
        let cases: Vec<(ClientCommand, &str)> = vec![
            (
                ClientCommand::ConfigBox {
                    box_id: 1,
                    color: RgbColor::new(0, 128, 255),
                    animation: AnimationMode::Breathing,
                    locked: Some(false),
                },
                "CONFIG_BOX:1:0,128,255:BREATHING:0",
            ),
            (
                ClientCommand::ConfigAll {
                    color: RgbColor::new(255, 255, 255),
                    animation: AnimationMode::ChaseDual,
                    locked: Some(true),
                },
                "CONFIG_ALL:255,255,255:CHASE_DUAL:1",
            ),
            (
                ClientCommand::SetColor {
                    box_id: 2,
                    color: RgbColor::new(10, 20, 30),
                    animation: Some(AnimationMode::Still),
                },
                "SET_COLOR:2:10,20,30:STILL",
            ),
            (
                ClientCommand::SetAnimation {
                    box_id: 3,
                    animation: AnimationMode::Confetti,
                },
                "SET_ANIM:3:CONFETTI",
            ),
            (
                ClientCommand::SetAnimationAll {
                    animation: AnimationMode::Rainbow,
                },
                "SET_ANIM_ALL:RAINBOW",
            ),
            (
                ClientCommand::SetBrightness {
                    brightness: 180,
                    box_id: None,
                },
                "SET_BRIGHTNESS:180",
            ),
            (
                ClientCommand::SetBrightness {
                    brightness: 200,
                    box_id: Some(4),
                },
                "SET_BRIGHTNESS:4:200",
            ),
            (
                ClientCommand::SetParam {
                    param: 128,
                    box_id: None,
                },
                "SET_PARAM_ALL:128",
            ),
            (
                ClientCommand::SetParam {
                    param: 64,
                    box_id: Some(5),
                },
                "SET_PARAM:5:64",
            ),
            (
                ClientCommand::Flash {
                    box_id: 1,
                    color: RgbColor::new(0, 255, 0),
                    duration_ms: Some(500),
                    repeats: Some(2),
                },
                "FLASH:1:0,255,0:500:2",
            ),
            (ClientCommand::Lock { box_id: 1 }, "LOCK:1"),
            (ClientCommand::LockAll, "LOCK_ALL"),
            (ClientCommand::LockOthers { except_id: 2 }, "LOCK_OTHERS:2"),
            (ClientCommand::Unlock { box_id: 1 }, "UNLOCK:1"),
            (ClientCommand::UnlockAll, "UNLOCK_ALL"),
            (ClientCommand::PauseAll, "PAUSE_ALL"),
            (ClientCommand::ResumeAll, "RESUME_ALL"),
            (ClientCommand::StageReady { color: None }, "STAGE_READY"),
            (
                ClientCommand::StageGo {
                    color: Some(RgbColor::new(0, 255, 0)),
                },
                "STAGE_GO:0,255,0",
            ),
            (ClientCommand::RestoreStandby, "RESTORE_STANDBY"),
            (
                ClientCommand::HighlightWinner {
                    box_id: 3,
                    color: None,
                },
                "HIGHLIGHT_WINNER:3",
            ),
            (
                ClientCommand::SoloActive {
                    box_id: 4,
                    color: RgbColor::new(255, 100, 0),
                    animation: AnimationMode::Pulse,
                },
                "SOLO_ACTIVE:4:255,100,0:PULSE",
            ),
            (ClientCommand::Probe { box_id: 6 }, "PROBE:6"),
            (ClientCommand::Unprobe, "UNPROBE"),
            (ClientCommand::Sleep { box_id: None }, "SLEEP_ALL"),
            (ClientCommand::Sleep { box_id: Some(7) }, "SLEEP:7"),
            (
                ClientCommand::SetSleepTimeout {
                    minutes: 15,
                    box_id: None,
                },
                "SET_SLEEP_TIMEOUT:15",
            ),
            (
                ClientCommand::SetSleepTimeout {
                    minutes: 30,
                    box_id: Some(8),
                },
                "SET_SLEEP_TIMEOUT:8:30",
            ),
            (ClientCommand::EnterOta { box_id: 9 }, "ENTER_OTA:9"),
            (ClientCommand::EnterHubOta, "ENTER_HUB_OTA"),
            (ClientCommand::ListDevices, "LIST_DEVICES"),
            (ClientCommand::Unregister { box_id: 10 }, "UNREGISTER:10"),
            (ClientCommand::ResetAll, "RESET_ALL"),
        ];

        for (cmd, expected) in cases {
            assert_eq!(encode_hub_command(&cmd).unwrap().as_deref(), Some(expected));
        }
    }

    #[test]
    fn enforces_box_id_and_raw_255_byte_bounds() {
        assert_eq!(
            encode_hub_command(&ClientCommand::Lock { box_id: 0 })
                .unwrap_err()
                .0,
            ErrorCode::InvalidBoxId
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::Lock { box_id: 21 })
                .unwrap_err()
                .0,
            ErrorCode::InvalidBoxId
        );

        let exact_255 = "A".repeat(255);
        assert_eq!(
            encode_hub_command(&ClientCommand::RawCommand {
                line: format!("{exact_255}\n")
            })
            .unwrap()
            .as_deref(),
            Some(exact_255.as_str())
        );

        let over_256 = "A".repeat(256);
        assert_eq!(
            encode_hub_command(&ClientCommand::RawCommand { line: over_256 })
                .unwrap_err()
                .0,
            ErrorCode::PayloadTooLarge
        );

        assert_eq!(
            encode_hub_command(&ClientCommand::RawCommand {
                line: "LOCK:1\nLOCK:2".to_string()
            })
            .unwrap_err()
            .0,
            ErrorCode::InvalidParams
        );
    }

    #[test]
    fn encodes_and_decodes_v2_hub_and_prop_lines() {
        assert_eq!(
            encode_hub_command(&ClientCommand::HubInfo).unwrap().as_deref(),
            Some("HUB_INFO")
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::SetChannel { channel: 6 })
                .unwrap()
                .as_deref(),
            Some("SET_CHANNEL:6")
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::ScanChannel)
                .unwrap()
                .as_deref(),
            Some("SCAN_CHANNEL")
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::SetPairingMode { open: false })
                .unwrap()
                .as_deref(),
            Some("PAIR_MODE:LOCKED")
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::IdentifyDevice { box_id: 12 })
                .unwrap()
                .as_deref(),
            Some("QL_SYS:12:IDENTIFY")
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::BombStart { box_id: 5 })
                .unwrap()
                .as_deref(),
            Some("QL_TX:5:10:020000")
        );
        assert_eq!(
            decode_hub_line("SYSTEM_MSG:HUB_RADIO:CH=6:MAC=AA:BB:CC:DD:EE:FF:PAIR=OPEN"),
            HubLine::HubRadio {
                channel: 6,
                mac: "AA:BB:CC:DD:EE:FF".to_string(),
                pairing_open: true,
            }
        );
        assert_eq!(
            decode_hub_line("DEV_JOIN:5:2:2.0:0018:ToyBomb"),
            HubLine::DevJoin {
                box_id: 5,
                kind: DeviceKind::ToyBomb,
                fw_version: "2.0".to_string(),
                capabilities: 0x0018,
                name: "ToyBomb".to_string(),
            }
        );
        assert_eq!(
            decode_hub_line("QL_RX:5:2:12:00:0000780078000101"),
            HubLine::QuestLinkRx {
                box_id: 5,
                kind: DeviceKind::ToyBomb,
                msg_type: 0x12,
                flags: 0x00,
                payload: vec![0x00, 0x00, 0x78, 0x00, 0x78, 0x00, 0x01, 0x01],
            }
        );
    }

    #[test]
    fn decodes_telemetry_lines() {
        assert_eq!(
            decode_hub_line("BOX_ID:2:STATUS:PRESSED"),
            HubLine::BoxStatus {
                box_id: 2,
                status: BoxStatus::Pressed
            }
        );
        assert_eq!(
            decode_hub_line("BOX_ID:2:FW:2.0"),
            HubLine::BoxFirmware {
                box_id: 2,
                fw_version: "2.0".to_string()
            }
        );
        assert_eq!(
            decode_hub_line("BOX_ID:3:EVENT:LONG_PRESS"),
            HubLine::BoxLongPress { box_id: 3 }
        );
        assert_eq!(
            decode_hub_line("BOX_ID:2:DISCONNECTED"),
            HubLine::BoxDisconnected { box_id: 2 }
        );
        assert_eq!(
            decode_hub_line("BOX_ID:2:OFFLINE"),
            HubLine::BoxDisconnected { box_id: 2 }
        );
        assert_eq!(
            decode_hub_line("SYSTEM_MSG:HUB_FW:2.1"),
            HubLine::HubFirmware {
                fw_version: "2.1".to_string()
            }
        );
    }
}
