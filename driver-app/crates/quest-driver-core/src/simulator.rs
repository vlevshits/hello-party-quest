use std::collections::BTreeMap;

use quest_driver_protocol::{
    AnimationMode, ClientCommand, EmulateEventKind, ErrorCode, RgbColor, DEFAULT_BOX_BRIGHTNESS,
    DEFAULT_SLEEP_TIMEOUT_MIN, MAX_DEVICES,
};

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

/// In-memory Receiver Hub v2 simulator used by Virtual Test Mode.
///
/// Emits exact Hub v2 ASCII lines so the rest of `DriverEngine` (`DeviceRegistry`,
/// `ServerMessage` translation, and `raw_rx`) behaves identically to physical hardware.
#[derive(Debug)]
pub struct VirtualHubSimulator {
    boxes: BTreeMap<u8, VirtualBox>,
    backup_states: Vec<BackupState>,
    is_paused: bool,
    is_probing: bool,
}

impl VirtualHubSimulator {
    pub fn new(box_count: u8) -> (Self, Vec<String>) {
        let count = box_count.clamp(1, MAX_DEVICES);
        let mut boxes = BTreeMap::new();
        let mut lines = Vec::new();
        for id in 1..=count {
            let color = VIRTUAL_PALETTE[(id - 1) as usize];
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
            lines.push(format!("BOX_ID:{id}:FW:2.0"));
            boxes.insert(id, vb);
        }

        (
            Self {
                boxes,
                backup_states: Vec::new(),
                is_paused: false,
                is_probing: false,
            },
            lines,
        )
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
        } else if cmd.starts_with("FLASH:") {
            // Mirror firmware-receiver/src/serial_protocol.cpp:744-789: silent on Serial/BLE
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
