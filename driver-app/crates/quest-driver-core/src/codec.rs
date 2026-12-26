use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, DeviceSource, ErrorCode, RgbColor,
    CMD_MAX_PAYLOAD_BYTES, MAX_DEVICES,
};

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
        | ClientCommand::EmulateEvent { .. } => return Ok(None),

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
    } else if let Some(msg) = line.strip_prefix("SYSTEM_MSG:") {
        if let Some(ver) = msg.strip_prefix("HUB_FW:") {
            let trimmed = ver.trim();
            if !trimmed.is_empty() {
                return HubLine::HubFirmware {
                    fw_version: trimmed.to_string(),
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
    fn enforces_box_id_and_raw_127_byte_bounds() {
        assert_eq!(
            encode_hub_command(&ClientCommand::Lock { box_id: 0 })
                .unwrap_err()
                .0,
            ErrorCode::InvalidBoxId
        );
        assert_eq!(
            encode_hub_command(&ClientCommand::Lock { box_id: 11 })
                .unwrap_err()
                .0,
            ErrorCode::InvalidBoxId
        );

        let exact_127 = "A".repeat(127);
        assert_eq!(
            encode_hub_command(&ClientCommand::RawCommand {
                line: format!("{exact_127}\n")
            })
            .unwrap()
            .as_deref(),
            Some(exact_127.as_str())
        );

        let over_128 = "A".repeat(128);
        assert_eq!(
            encode_hub_command(&ClientCommand::RawCommand { line: over_128 })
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
