use std::collections::{BTreeMap, BTreeSet};
use std::time::{Duration, Instant};

use quest_driver_protocol::{
    AnimationMode, ClientCommand, EmulateEventKind, ErrorCode, RgbColor, DEFAULT_BOX_BRIGHTNESS,
    MAX_DEVICES,
};

const MAX_PHONE_SLOTS: u8 = 10;
use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;

/// Shared single-file smartphone button web remote served on `/remote` (and embedded gzipped on ESP32).
pub const REMOTE_HTML: &str = include_str!("../assets/remote.html");

/// Grace window to retain a disconnected phone's `box_id` so page refreshes reclaim the same slot.
pub const PHONE_RECLAIM_WINDOW: Duration = Duration::from_secs(30);

/// Maximum inbound JSON text frame size for smartphone WebSocket connections (`4 KiB`).
pub const MAX_PHONE_WS_FRAME_BYTES: usize = 4_096;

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

/// Inbound JSON frame sent by `remote.html` over `/remote/ws`.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum PhoneClientMsg {
    Join {
        tok: String,
        #[serde(default)]
        name: String,
        #[serde(default)]
        pin: Option<String>,
    },
    Name {
        v: String,
    },
    Press,
    Release,
    Long,
    Ping,
}

/// Outbound JSON frame pushed to `remote.html` over `/remote/ws`.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum PhoneServerMsg {
    Joined {
        id: u8,
        name: String,
        r: u8,
        g: u8,
        b: u8,
        anim: AnimationMode,
        brt: u8,
        param: u8,
        locked: bool,
        paused: bool,
        probing: bool,
        lang: String,
    },
    State {
        id: u8,
        name: String,
        r: u8,
        g: u8,
        b: u8,
        anim: AnimationMode,
        brt: u8,
        param: u8,
        locked: bool,
        paused: bool,
        probing: bool,
        lang: String,
    },
    Lang {
        v: String,
    },
    Flash {
        r: u8,
        g: u8,
        b: u8,
        ms: u16,
        rep: u8,
    },
    LockedFb,
    Pong,
    Err {
        code: String,
        msg: String,
    },
}

/// Sanitizes a phone token to printable ASCII hex/alphanumeric (`1..=32` chars).
pub fn sanitize_phone_token(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(32)
        .collect()
}

/// Sanitizes a player/team display name from a phone (`0..=32` chars, strips `:`, `\r`, `\n`, control chars).
pub fn sanitize_phone_name(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control() && *c != ':')
        .take(32)
        .collect();
    let final_s = cleaned.trim().to_string();
    if final_s.is_empty() {
        None
    } else {
        Some(final_s)
    }
}

#[derive(Debug, Clone)]
struct PhoneBackupState {
    box_id: u8,
    locked: bool,
    soft_locked: bool,
    r: u8,
    g: u8,
    b: u8,
    anim_mode: AnimationMode,
    anim_param: u8,
}

#[derive(Debug)]
struct PhoneSlot {
    box_id: u8,
    token: String,
    session_id: u64,
    online: bool,
    disconnected_at: Option<Instant>,
    tx: Option<mpsc::Sender<PhoneServerMsg>>,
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
    locked: bool,
    soft_locked: bool,
    player_name: Option<String>,
}

impl PhoneSlot {
    fn to_state_msg(
        &self,
        paused: bool,
        probing: bool,
        override_name: Option<&str>,
        lang: &str,
    ) -> PhoneServerMsg {
        let name = override_name
            .or(self.player_name.as_deref())
            .unwrap_or("")
            .to_string();
        PhoneServerMsg::State {
            id: self.box_id,
            name,
            r: self.r,
            g: self.g,
            b: self.b,
            anim: self.anim_mode,
            brt: self.brightness,
            param: self.anim_param,
            locked: self.locked,
            paused,
            probing,
            lang: lang.to_string(),
        }
    }

    fn to_joined_msg(
        &self,
        paused: bool,
        probing: bool,
        override_name: Option<&str>,
        lang: &str,
    ) -> PhoneServerMsg {
        let name = override_name
            .or(self.player_name.as_deref())
            .unwrap_or("")
            .to_string();
        PhoneServerMsg::Joined {
            id: self.box_id,
            name,
            r: self.r,
            g: self.g,
            b: self.b,
            anim: self.anim_mode,
            brt: self.brightness,
            param: self.anim_param,
            locked: self.locked,
            paused,
            probing,
            lang: lang.to_string(),
        }
    }

    fn send_msg(&self, msg: PhoneServerMsg) {
        if let Some(tx) = &self.tx {
            let _ = tx.try_send(msg);
        }
    }
}

/// Manages LAN smartphone button slots (`DeviceSource::PhoneLan`) inside `DriverEngine`.
///
/// Mirrors Hub v2 state transitions so physical, virtual, and smartphone buttons respond
/// identically to every game-app WebSocket command.
#[derive(Debug)]
pub struct PhoneManager {
    slots: BTreeMap<u8, PhoneSlot>,
    next_session_id: u64,
    backup_states: Vec<PhoneBackupState>,
    is_paused: bool,
    is_probing: bool,
    probing_box_id: Option<u8>,
    lang: String,
}

impl Default for PhoneManager {
    fn default() -> Self {
        Self {
            slots: BTreeMap::new(),
            next_session_id: 0,
            backup_states: Vec::new(),
            is_paused: false,
            is_probing: false,
            probing_box_id: None,
            lang: "en".to_string(),
        }
    }
}

impl PhoneManager {
    pub fn current_lang(&self) -> &str {
        if self.lang.eq_ignore_ascii_case("ru") {
            "ru"
        } else {
            "en"
        }
    }

    pub fn set_language(&mut self, raw_lang: &str) {
        let norm = if raw_lang.trim().eq_ignore_ascii_case("ru") {
            "ru"
        } else {
            "en"
        };
        self.lang = norm.to_string();
        for slot in self.slots.values() {
            if slot.online {
                slot.send_msg(PhoneServerMsg::Lang {
                    v: norm.to_string(),
                });
            }
        }
    }

    pub fn has_any_slot(&self) -> bool {
        !self.slots.is_empty()
    }

    pub fn contains(&self, box_id: u8) -> bool {
        self.slots.contains_key(&box_id)
    }

    pub fn slot_ids(&self) -> Vec<u8> {
        self.slots.keys().copied().collect()
    }

    fn alloc_session_id(&mut self) -> u64 {
        self.next_session_id = self.next_session_id.wrapping_add(1).max(1);
        self.next_session_id
    }

    fn pick_free_id(&self, occupied_external_ids: &BTreeSet<u8>) -> Option<u8> {
        let _ = MAX_DEVICES;
        (1..=MAX_PHONE_SLOTS).find(|id| !occupied_external_ids.contains(id) && !self.slots.contains_key(id))
    }

    /// Joins or reconnects a smartphone button into a slot `1..=10`.
    /// Returns `(box_id, session_id, is_new, effective_name, joined_msg, synthetic_hub_lines)`.
    #[allow(clippy::type_complexity)]
    pub fn join_phone(
        &mut self,
        raw_token: &str,
        raw_name: &str,
        occupied_external_ids: &BTreeSet<u8>,
        existing_box_names: &BTreeMap<u8, String>,
        tx: mpsc::Sender<PhoneServerMsg>,
        now: Instant,
    ) -> Result<(u8, u64, bool, Option<String>, PhoneServerMsg, Vec<String>), (String, String)> {
        let token = sanitize_phone_token(raw_token);
        if token.is_empty() {
            return Err(("invalid_token".to_string(), "Missing client token".to_string()));
        }
        let requested_name = sanitize_phone_name(raw_name);
        let session_id = self.alloc_session_id();

        // Check if this token already owns a slot not stolen by external hardware
        let reclaim_id = self
            .slots
            .iter()
            .find(|(id, s)| s.token == token && !occupied_external_ids.contains(id))
            .map(|(id, _)| *id);

        if let Some(box_id) = reclaim_id {
            let lang = self.current_lang().to_string();
            let slot = self.slots.get_mut(&box_id).expect("slot exists");
            // Kick previous socket if still open
            if let Some(prev_tx) = slot.tx.take() {
                let _ = prev_tx.try_send(PhoneServerMsg::Err {
                    code: "kicked".to_string(),
                    msg: "Connected from another session".to_string(),
                });
            }
            slot.session_id = session_id;
            slot.online = true;
            slot.disconnected_at = None;
            slot.tx = Some(tx);
            if let Some(n) = requested_name {
                slot.player_name = Some(n);
            }
            let effective_name = existing_box_names
                .get(&box_id)
                .cloned()
                .or_else(|| slot.player_name.clone());
            let joined = slot.to_joined_msg(
                self.is_paused,
                self.probing_box_id == Some(box_id),
                effective_name.as_deref(),
                &lang,
            );
            let mut lines = emit_slot_full_state(slot);
            lines.push(format!("BOX_ID:{box_id}:CONNECTED"));
            let _ = now;
            return Ok((box_id, session_id, false, effective_name, joined, lines));
        }

        let Some(box_id) = self.pick_free_id(occupied_external_ids) else {
            return Err((
                "full".to_string(),
                format!("All {MAX_PHONE_SLOTS} button slots are currently in use"),
            ));
        };

        let color = VIRTUAL_PALETTE[(box_id - 1) as usize % VIRTUAL_PALETTE.len()];
        let slot = PhoneSlot {
            box_id,
            token,
            session_id,
            online: true,
            disconnected_at: None,
            tx: Some(tx),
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
            locked: false,
            soft_locked: false,
            player_name: requested_name,
        };
        let effective_name = slot
            .player_name
            .clone()
            .or_else(|| existing_box_names.get(&box_id).cloned());
        let joined = slot.to_joined_msg(
            self.is_paused,
            self.probing_box_id == Some(box_id),
            effective_name.as_deref(),
            self.current_lang(),
        );
        let mut lines = emit_slot_full_state(&slot);
        lines.push(format!("BOX_ID:{box_id}:CONNECTED"));
        self.slots.insert(box_id, slot);
        Ok((box_id, session_id, true, effective_name, joined, lines))
    }

    /// Updates a phone's player-supplied display name and pushes updated `state`.
    pub fn set_player_name(
        &mut self,
        box_id: u8,
        session_id: u64,
        raw_name: &str,
    ) -> Option<Option<String>> {
        let lang = self.current_lang().to_string();
        let slot = self.slots.get_mut(&box_id)?;
        if slot.session_id != session_id {
            return None;
        }
        let clean = sanitize_phone_name(raw_name);
        slot.player_name = clean.clone();
        let msg = slot.to_state_msg(
            self.is_paused,
            self.probing_box_id == Some(box_id),
            clean.as_deref(),
            &lang,
        );
        slot.send_msg(msg);
        Some(clean)
    }

    /// Pushes a host-side rename update to the connected phone.
    pub fn push_name_update(&mut self, box_id: u8, new_name: Option<&str>) {
        let lang = self.current_lang().to_string();
        if let Some(slot) = self.slots.get_mut(&box_id) {
            slot.player_name = new_name.and_then(sanitize_phone_name);
            let msg = slot.to_state_msg(
                self.is_paused,
                self.probing_box_id == Some(box_id),
                slot.player_name.as_deref(),
                &lang,
            );
            slot.send_msg(msg);
        }
    }

    /// Marks a phone offline while retaining its slot for `PHONE_RECLAIM_WINDOW`.
    pub fn disconnect_phone(&mut self, box_id: u8, session_id: u64, now: Instant) -> Vec<String> {
        let Some(slot) = self.slots.get_mut(&box_id) else {
            return Vec::new();
        };
        if slot.session_id != session_id {
            return Vec::new();
        }
        slot.online = false;
        slot.tx = None;
        slot.disconnected_at = Some(now);
        vec![format!("BOX_ID:{box_id}:DISCONNECTED")]
    }

    /// Removes offline phones whose reclaim grace window has expired.
    pub fn prune_expired(&mut self, now: Instant) -> Vec<(u8, Vec<String>)> {
        let expired: Vec<u8> = self
            .slots
            .iter()
            .filter(|(_, s)| {
                !s.online
                    && s.disconnected_at
                        .is_some_and(|t| now.saturating_duration_since(t) >= PHONE_RECLAIM_WINDOW)
            })
            .map(|(id, _)| *id)
            .collect();

        let mut out = Vec::new();
        for id in expired {
            self.slots.remove(&id);
            out.push((id, vec![format!("BOX_ID:{id}:STATUS:UNREGISTERED")]));
        }
        out
    }

    /// Immediately disconnects and removes a single phone slot.
    pub fn kick_phone(&mut self, box_id: u8) -> Vec<String> {
        if let Some(mut slot) = self.slots.remove(&box_id) {
            if let Some(tx) = slot.tx.take() {
                let _ = tx.try_send(PhoneServerMsg::Err {
                    code: "kicked".to_string(),
                    msg: "Removed by host".to_string(),
                });
            }
            if self.probing_box_id == Some(box_id) {
                self.probing_box_id = None;
                self.is_probing = false;
            }
            vec![format!("BOX_ID:{box_id}:STATUS:UNREGISTERED")]
        } else {
            Vec::new()
        }
    }

    /// Disconnects and clears all LAN phone slots.
    pub fn disconnect_all(&mut self) -> Vec<(u8, Vec<String>)> {
        let ids: Vec<u8> = self.slots.keys().copied().collect();
        let mut out = Vec::new();
        for id in ids {
            let lines = self.kick_phone(id);
            out.push((id, lines));
        }
        self.backup_states.clear();
        self.is_paused = false;
        self.is_probing = false;
        self.probing_box_id = None;
        out
    }

    /// Moves any LAN phone colliding with newly discovered physical/hub box IDs to a free slot.
    pub fn evict_collisions(
        &mut self,
        external_ids: &BTreeSet<u8>,
        box_names: &BTreeMap<u8, String>,
    ) -> Vec<(u8, Option<u8>, Vec<String>)> {
        let colliding: Vec<u8> = self
            .slots
            .keys()
            .copied()
            .filter(|id| external_ids.contains(id))
            .collect();
        let mut results = Vec::new();

        for old_id in colliding {
            let Some(mut slot) = self.slots.remove(&old_id) else {
                continue;
            };
            if let Some(new_id) = self.pick_free_id(external_ids) {
                slot.box_id = new_id;
                let effective_name = slot
                    .player_name
                    .clone()
                    .or_else(|| box_names.get(&new_id).cloned());
                let joined = slot.to_joined_msg(
                    self.is_paused,
                    self.probing_box_id == Some(new_id),
                    effective_name.as_deref(),
                    self.current_lang(),
                );
                slot.send_msg(joined);
                let mut lines = emit_slot_full_state(&slot);
                if slot.online {
                    lines.push(format!("BOX_ID:{new_id}:CONNECTED"));
                } else {
                    lines.push(format!("BOX_ID:{new_id}:DISCONNECTED"));
                }
                self.slots.insert(new_id, slot);
                results.push((old_id, Some(new_id), lines));
            } else {
                if let Some(tx) = slot.tx.take() {
                    let _ = tx.try_send(PhoneServerMsg::Err {
                        code: "full".to_string(),
                        msg: "Slot reassigned to physical button box".to_string(),
                    });
                }
                results.push((old_id, None, Vec::new()));
            }
        }

        results
    }

    /// Processes a press, release, or long-press from a connected smartphone button.
    pub fn handle_input(&self, box_id: u8, session_id: u64, event: EmulateEventKind) -> Vec<String> {
        let Some(slot) = self.slots.get(&box_id) else {
            return Vec::new();
        };
        if slot.session_id != session_id {
            return Vec::new();
        }
        match event {
            EmulateEventKind::Pressed => {
                if slot.locked {
                    slot.send_msg(PhoneServerMsg::LockedFb);
                    vec![format!("BOX_ID:{box_id}:STATUS:LOCKED")]
                } else {
                    vec![format!("BOX_ID:{box_id}:STATUS:PRESSED")]
                }
            }
            EmulateEventKind::Released => vec![format!("BOX_ID:{box_id}:EVENT:RELEASED")],
            EmulateEventKind::LongPress => vec![format!("BOX_ID:{box_id}:EVENT:LONG_PRESS")],
        }
    }

    fn save_backup(&mut self) {
        self.backup_states = self
            .slots
            .values()
            .map(|s| PhoneBackupState {
                box_id: s.box_id,
                locked: s.locked,
                soft_locked: s.soft_locked,
                r: s.r,
                g: s.g,
                b: s.b,
                anim_mode: s.anim_mode,
                anim_param: s.anim_param,
            })
            .collect();
    }

    fn restore_backup(&mut self) -> Vec<String> {
        let mut out = Vec::new();
        let lang = self.current_lang().to_string();
        let backups = std::mem::take(&mut self.backup_states);
        for bk in backups {
            if let Some(s) = self.slots.get_mut(&bk.box_id) {
                s.locked = bk.locked;
                s.soft_locked = bk.soft_locked;
                s.r = bk.r;
                s.g = bk.g;
                s.b = bk.b;
                s.anim_mode = bk.anim_mode;
                s.anim_param = bk.anim_param;
                let msg = s.to_state_msg(false, false, s.player_name.as_deref(), &lang);
                s.send_msg(msg);
                out.extend(emit_slot_full_state(s));
            }
        }
        out
    }

    fn notify_slot(&self, box_id: u8) {
        if let Some(s) = self.slots.get(&box_id) {
            let msg = s.to_state_msg(
                self.is_paused,
                self.probing_box_id == Some(box_id),
                s.player_name.as_deref(),
                self.current_lang(),
            );
            s.send_msg(msg);
        }
    }

    /// Applies a validated `ClientCommand` (and optional ASCII line) to all affected phone slots,
    /// pushing live JSON updates over `/remote/ws` and returning synthetic Hub ASCII lines.
    pub fn apply_command(&mut self, cmd: &ClientCommand) -> Vec<String> {
        let mut out = Vec::new();
        if self.slots.is_empty() {
            return out;
        }

        match cmd {
            ClientCommand::ConfigBox {
                box_id,
                color,
                animation,
                locked,
            } => {
                if let Some(s) = self.slots.get_mut(box_id) {
                    s.r = color.r;
                    s.g = color.g;
                    s.b = color.b;
                    s.standby_r = color.r;
                    s.standby_g = color.g;
                    s.standby_b = color.b;
                    s.anim_mode = *animation;
                    s.standby_anim = *animation;
                    if let Some(l) = locked {
                        s.locked = *l;
                        s.soft_locked = false;
                    }
                    out.extend(emit_slot_full_state(s));
                }
                self.notify_slot(*box_id);
            }
            ClientCommand::ConfigAll {
                color,
                animation,
                locked,
            } => {
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.r = color.r;
                        s.g = color.g;
                        s.b = color.b;
                        s.standby_r = color.r;
                        s.standby_g = color.g;
                        s.standby_b = color.b;
                        s.anim_mode = *animation;
                        s.standby_anim = *animation;
                        if let Some(l) = locked {
                            s.locked = *l;
                            s.soft_locked = false;
                        }
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
            }
            ClientCommand::SetColor {
                box_id,
                color,
                animation,
            } => {
                if let Some(s) = self.slots.get_mut(box_id) {
                    s.r = color.r;
                    s.g = color.g;
                    s.b = color.b;
                    if s.locked {
                        s.soft_locked = true;
                    }
                    if let Some(a) = animation {
                        s.anim_mode = *a;
                    }
                    out.push(format!("BOX_ID:{}:COLOR:{},{},{}", s.box_id, s.r, s.g, s.b));
                    out.push(format!(
                        "BOX_ID:{}:ANIM:{}",
                        s.box_id,
                        s.anim_mode.as_firmware_str()
                    ));
                }
                self.notify_slot(*box_id);
            }
            ClientCommand::SetAnimation { box_id, animation } => {
                if let Some(s) = self.slots.get_mut(box_id) {
                    s.anim_mode = *animation;
                    s.standby_anim = *animation;
                    out.push(format!(
                        "BOX_ID:{}:ANIM:{}",
                        s.box_id,
                        animation.as_firmware_str()
                    ));
                }
                self.notify_slot(*box_id);
            }
            ClientCommand::SetAnimationAll { animation } => {
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.anim_mode = *animation;
                        s.standby_anim = *animation;
                        out.push(format!(
                            "BOX_ID:{}:ANIM:{}",
                            s.box_id,
                            animation.as_firmware_str()
                        ));
                    }
                    self.notify_slot(id);
                }
            }
            ClientCommand::SetBrightness { brightness, box_id } => {
                let brt = (*brightness).max(1);
                match box_id {
                    Some(id) => {
                        if let Some(s) = self.slots.get_mut(id) {
                            s.brightness = brt;
                            out.push(format!("SYSTEM_MSG:BRIGHTNESS:{id}:{brt}"));
                        }
                        self.notify_slot(*id);
                    }
                    None => {
                        let ids = self.slot_ids();
                        for id in &ids {
                            if let Some(s) = self.slots.get_mut(id) {
                                s.brightness = brt;
                            }
                            self.notify_slot(*id);
                        }
                        out.push(format!("SYSTEM_MSG:BRIGHTNESS_ALL:{brt}"));
                    }
                }
            }
            ClientCommand::SetParam { param, box_id } => match box_id {
                Some(id) => {
                    if let Some(s) = self.slots.get_mut(id) {
                        s.anim_param = *param;
                        out.push(format!("SYSTEM_MSG:PARAM:{id}:{param}"));
                    }
                    self.notify_slot(*id);
                }
                None => {
                    let ids = self.slot_ids();
                    for id in &ids {
                        if let Some(s) = self.slots.get_mut(id) {
                            s.anim_param = *param;
                        }
                        self.notify_slot(*id);
                    }
                    out.push(format!("SYSTEM_MSG:PARAM_ALL:{param}"));
                }
            },
            ClientCommand::Flash {
                box_id,
                color,
                duration_ms,
                repeats,
            } => {
                if let Some(s) = self.slots.get(box_id) {
                    s.send_msg(PhoneServerMsg::Flash {
                        r: color.r,
                        g: color.g,
                        b: color.b,
                        ms: duration_ms.unwrap_or(500),
                        rep: repeats.unwrap_or(1),
                    });
                }
            }
            ClientCommand::Lock { box_id } => {
                if let Some(s) = self.slots.get_mut(box_id) {
                    s.locked = true;
                    s.soft_locked = false;
                    out.push(format!("BOX_ID:{box_id}:STATUS:LOCKED"));
                }
                self.notify_slot(*box_id);
            }
            ClientCommand::LockAll => {
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = true;
                        s.soft_locked = false;
                        out.push(format!("BOX_ID:{id}:STATUS:LOCKED"));
                    }
                    self.notify_slot(id);
                }
            }
            ClientCommand::LockOthers { except_id } => {
                let ids = self.slot_ids();
                for id in ids {
                    if id != *except_id {
                        if let Some(s) = self.slots.get_mut(&id) {
                            s.locked = true;
                            s.soft_locked = false;
                            out.push(format!("BOX_ID:{id}:STATUS:LOCKED"));
                        }
                        self.notify_slot(id);
                    }
                }
            }
            ClientCommand::Unlock { box_id } => {
                if let Some(s) = self.slots.get_mut(box_id) {
                    s.locked = false;
                    s.soft_locked = false;
                    out.push(format!("BOX_ID:{box_id}:STATUS:IDLE"));
                }
                self.notify_slot(*box_id);
            }
            ClientCommand::UnlockAll => {
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = false;
                        s.soft_locked = false;
                        out.push(format!("BOX_ID:{id}:STATUS:IDLE"));
                    }
                    self.notify_slot(id);
                }
            }
            ClientCommand::PauseAll => {
                if !self.is_paused {
                    self.save_backup();
                    self.is_paused = true;
                }
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = true;
                        s.soft_locked = true;
                        s.r = 60;
                        s.g = 45;
                        s.b = 10;
                        s.anim_mode = AnimationMode::Still;
                        out.push(format!("BOX_ID:{id}:STATUS:LOCKED"));
                    }
                    self.notify_slot(id);
                }
                out.push("SYSTEM_MSG:PAUSE_ALL_ACTIVE".to_string());
            }
            ClientCommand::ResumeAll => {
                if self.is_paused {
                    self.is_paused = false;
                    out.extend(self.restore_backup());
                } else {
                    let ids = self.slot_ids();
                    for id in ids {
                        if let Some(s) = self.slots.get_mut(&id) {
                            s.locked = false;
                            s.soft_locked = false;
                            out.push(format!("BOX_ID:{id}:STATUS:IDLE"));
                        }
                        self.notify_slot(id);
                    }
                }
                out.push("SYSTEM_MSG:RESUME_ALL_COMPLETE".to_string());
            }
            ClientCommand::StageReady { color } => {
                let c = color.unwrap_or(RgbColor::new(255, 0, 0));
                self.is_paused = false;
                self.is_probing = false;
                self.probing_box_id = None;
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = false;
                        s.soft_locked = false;
                        s.r = c.r;
                        s.g = c.g;
                        s.b = c.b;
                        s.anim_mode = AnimationMode::Pulse;
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push("SYSTEM_MSG:STAGE_READY_ACTIVE".to_string());
            }
            ClientCommand::StageGo { color } => {
                let c = color.unwrap_or(RgbColor::new(0, 255, 0));
                self.is_paused = false;
                self.is_probing = false;
                self.probing_box_id = None;
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = false;
                        s.soft_locked = false;
                        s.r = c.r;
                        s.g = c.g;
                        s.b = c.b;
                        s.anim_mode = AnimationMode::Circle;
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push("SYSTEM_MSG:STAGE_GO_ACTIVE".to_string());
            }
            ClientCommand::RestoreStandby => {
                self.is_paused = false;
                self.is_probing = false;
                self.probing_box_id = None;
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        s.locked = false;
                        s.soft_locked = false;
                        s.r = s.standby_r;
                        s.g = s.standby_g;
                        s.b = s.standby_b;
                        s.anim_mode = s.standby_anim;
                        s.anim_param = 0;
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push("SYSTEM_MSG:STANDBY_RESTORED".to_string());
            }
            ClientCommand::HighlightWinner { box_id, color } => {
                let c = color.unwrap_or(RgbColor::new(0, 255, 0));
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        if id == *box_id {
                            s.locked = false;
                            s.soft_locked = false;
                            s.r = c.r;
                            s.g = c.g;
                            s.b = c.b;
                            s.anim_mode = AnimationMode::Pulse;
                        } else {
                            s.locked = true;
                            s.soft_locked = true;
                            s.r = 50;
                            s.g = 0;
                            s.b = 0;
                            s.anim_mode = AnimationMode::Still;
                        }
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push(format!("SYSTEM_MSG:WINNER_HIGHLIGHTED:{box_id}"));
            }
            ClientCommand::SoloActive {
                box_id,
                color,
                animation,
            } => {
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        if id == *box_id {
                            s.locked = false;
                            s.soft_locked = false;
                            s.r = color.r;
                            s.g = color.g;
                            s.b = color.b;
                            s.anim_mode = *animation;
                        } else {
                            s.locked = true;
                            s.soft_locked = true;
                            s.r = 0;
                            s.g = 0;
                            s.b = 0;
                            s.anim_mode = AnimationMode::Still;
                        }
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push(format!("SYSTEM_MSG:SOLO_ACTIVE:{box_id}"));
            }
            ClientCommand::Probe { box_id } => {
                if !self.is_probing {
                    self.save_backup();
                    self.is_probing = true;
                }
                self.probing_box_id = Some(*box_id);
                let ids = self.slot_ids();
                for id in ids {
                    if let Some(s) = self.slots.get_mut(&id) {
                        if id == *box_id {
                            s.locked = false;
                            s.soft_locked = false;
                            s.r = 255;
                            s.g = 255;
                            s.b = 255;
                            s.anim_mode = AnimationMode::Circle;
                        } else {
                            s.locked = true;
                            s.soft_locked = true;
                            s.r = 0;
                            s.g = 0;
                            s.b = 0;
                            s.anim_mode = AnimationMode::Still;
                        }
                        out.extend(emit_slot_full_state(s));
                    }
                    self.notify_slot(id);
                }
                out.push(format!("SYSTEM_MSG:PROBE_ACTIVE:{box_id}"));
            }
            ClientCommand::Unprobe => {
                if self.is_probing {
                    self.is_probing = false;
                    self.probing_box_id = None;
                    out.extend(self.restore_backup());
                    out.push("SYSTEM_MSG:PROBE_RESTORED".to_string());
                }
            }
            ClientCommand::Unregister { box_id } => {
                out.extend(self.kick_phone(*box_id));
            }
            ClientCommand::ResetAll => {
                for (_, lines) in self.disconnect_all() {
                    out.extend(lines);
                }
            }
            ClientCommand::ListDevices => {
                for s in self.slots.values() {
                    out.extend(emit_slot_full_state(s));
                }
            }
            ClientCommand::EmulateEvent { box_id, event } => {
                if let Some(s) = self.slots.get(box_id) {
                    out.extend(self.handle_input(*box_id, s.session_id, *event));
                }
            }
            _ => {}
        }

        out
    }

    pub fn validate_single_box_target(cmd: &ClientCommand) -> Result<Option<u8>, (ErrorCode, String)> {
        let target = match cmd {
            ClientCommand::ConfigBox { box_id, .. }
            | ClientCommand::SetColor { box_id, .. }
            | ClientCommand::SetAnimation { box_id, .. }
            | ClientCommand::Flash { box_id, .. }
            | ClientCommand::Lock { box_id }
            | ClientCommand::Unlock { box_id }
            | ClientCommand::Unregister { box_id } => Some(*box_id),
            ClientCommand::SetBrightness { box_id, .. }
            | ClientCommand::SetParam { box_id, .. } => *box_id,
            _ => None,
        };
        Ok(target)
    }
}

fn emit_slot_full_state(s: &PhoneSlot) -> Vec<String> {
    vec![
        format!(
            "BOX_ID:{}:STATUS:{}",
            s.box_id,
            if s.locked { "LOCKED" } else { "IDLE" }
        ),
        format!("BOX_ID:{}:COLOR:{},{},{}", s.box_id, s.r, s.g, s.b),
        format!("BOX_ID:{}:ANIM:{}", s.box_id, s.anim_mode.as_firmware_str()),
    ]
}
