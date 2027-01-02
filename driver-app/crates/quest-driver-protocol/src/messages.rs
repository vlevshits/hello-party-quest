use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::types::{
    AnimationMode, BombEventKind, BombWireKind, ControlChangeReason, ControllerInfo, DeviceState,
    EmulateEventKind, QuestBoxLedMode, QuestBoxRfidScan, RgbColor, StateSnapshot, SystemSeverity,
    ToyBombState, TransportStatus,
};

/// Client -> Driver WebSocket message envelope.
///
/// Wraps `ClientCommand` with an optional `req_id` correlation token so unit-like
/// tagged variants deserialize cleanly alongside `req_id`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ClientMessage {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub req_id: Option<String>,
    #[serde(flatten)]
    pub command: ClientCommand,
}

/// Tagged Client -> Driver `v1` commands (`type` discriminator).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientCommand {
    // --- Session, Lease & State ---
    /// Opens the WebSocket session, validates `protocol_version` (must equal `1`) and optional LAN PIN `token`, and returns `AckData::Hello` (`client_id` + initial `StateSnapshot`).
    Hello {
        client_name: String,
        protocol_version: u32,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        token: Option<String>,
        #[serde(default)]
        subscribe_raw: bool,
    },
    /// Connectivity and clock-sync heartbeat; returns `AckData::Pong` (`pong: true`, `server_ts_ms`).
    Ping,
    /// Returns the full cached `StateSnapshot` (`AckData::State`) without requiring an active transport or Active Controller lease.
    GetState,
    /// Claims or steals (`force: true`) the exclusive Active Controller write lease; returns `AckData::Controller`.
    ClaimControl {
        #[serde(default)]
        force: bool,
    },
    /// Releases this client's Active Controller lease, optionally running `restore_standby` (defaults to `true`); returns `Ack` with omitted `data`.
    ReleaseControl {
        #[serde(default = "default_true")]
        restore_standby: bool,
    },

    // --- Hardware LED, Lock, Scene & Power Commands ---
    /// Persists standby RGB color, `animation`, and optional `locked` state (`null` preserves lock) for a single box (`1..=10`) to Hub NVS.
    ConfigBox {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        color: RgbColor,
        animation: AnimationMode,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        locked: Option<bool>,
    },
    /// Persists standby RGB color, `animation`, and optional `locked` state (`null` preserves lock) across all paired boxes in Hub NVS.
    ConfigAll {
        color: RgbColor,
        animation: AnimationMode,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        locked: Option<bool>,
    },
    /// Sets a transient live RGB color (and optional `animation`; `null` preserves current animation) on box `1..=10` without overwriting NVS standby config.
    SetColor {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        color: RgbColor,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        animation: Option<AnimationMode>,
    },
    /// Persists a standby LED `animation` mode for box `1..=10` in Hub NVS.
    SetAnimation {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        animation: AnimationMode,
    },
    /// Persists a shared standby LED `animation` mode across all paired boxes in Hub NVS.
    SetAnimationAll {
        animation: AnimationMode,
    },
    /// Persists LED brightness (`1..=255`, default `200`) for one box (`box_id: 1..=10`) or broadcasts to all boxes when `box_id` is omitted/`null`.
    SetBrightness {
        #[schemars(range(min = 1, max = 255))]
        brightness: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 1, max = 20))]
        box_id: Option<u8>,
    },
    /// Sets transient animation parameter `param` (`0..=255`; speed, progress fill, or quadrant bitmask) on one box (`1..=10`) or all boxes when `box_id` is omitted/`null`.
    SetParam {
        param: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 1, max = 20))]
        box_id: Option<u8>,
    },
    /// Plays a non-destructive transient flash burst on box `1..=10` (`duration_ms` `10..=2550` default `500`, `repeats` `1..=10` default `1`), then automatically restores prior LED state.
    Flash {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        color: RgbColor,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 10, max = 2550))]
        duration_ms: Option<u16>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 1, max = 20))]
        repeats: Option<u8>,
    },
    /// Hard-locks a single box (`1..=10`, persistent in Hub NVS; shows red lock feedback on press).
    Lock {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Hard-locks all paired boxes (persistent in Hub NVS).
    LockAll,
    /// Hard-locks every paired box except `except_id` (`1..=10`, persistent in Hub NVS).
    LockOthers {
        #[schemars(range(min = 1, max = 20))]
        except_id: u8,
    },
    /// Unlocks a single box (`1..=10`, persistent in Hub NVS).
    Unlock {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Unlocks all paired boxes (persistent in Hub NVS).
    UnlockAll,
    /// Saves a snapshot and soft-locks all boxes in dim amber `(60, 45, 10)` `still` (`paused = true`) until `resume_all` or `restore_standby`.
    PauseAll,
    /// Restores the pre-pause snapshot and clears `paused` (or unlocks all boxes if not paused).
    ResumeAll,
    /// Prepares all boxes for a round: unlocks all with `pulse` animation and transient RGB (defaults to `(255, 0, 0)` red when `color` is omitted/`null`).
    StageReady {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<RgbColor>,
    },
    /// Starts the active round: unlocks all boxes with `circle` animation and transient RGB (defaults to `(0, 255, 0)` green when `color` is omitted/`null`).
    StageGo {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<RgbColor>,
    },
    /// Unlocks all boxes, resets `anim_param` to `0`, clears `paused`/`probing_box_id`, and restores each box's persisted Hub NVS standby color & animation.
    RestoreStandby,
    /// Highlights winner `box_id` (`1..=10`, unlocked `pulse`, defaults to `(0, 255, 0)` green when `color` omitted/`null`) and soft-locks all others in dim red `(50, 0, 0)` `still`.
    HighlightWinner {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<RgbColor>,
    },
    /// Unlocks only `box_id` (`1..=10`) with custom `color` + `animation`, while blacking out `(0, 0, 0)` and soft-locking all other boxes.
    SoloActive {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        color: RgbColor,
        animation: AnimationMode,
    },
    /// Isolates `box_id` (`1..=10`) with bright white `(255, 255, 255)` `circle` while soft-locking/blacking out others, saving a snapshot for `unprobe`.
    Probe {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Restores the pre-probe LED and lock snapshot and clears `probing_box_id`.
    Unprobe,
    /// Commands one box (`1..=10`) or all boxes (`box_id` omitted/`null`) to enter deep sleep immediately.
    Sleep {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 1, max = 20))]
        box_id: Option<u8>,
    },
    /// Sets inactivity deep-sleep timeout (`0..=255` minutes; `0` disables auto-sleep, default `10`) on one box (`1..=10`) or all boxes (`box_id` omitted/`null`).
    SetSleepTimeout {
        minutes: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(range(min = 1, max = 20))]
        box_id: Option<u8>,
    },
    /// Admin command: reboots box `1..=10` into Wi-Fi SoftAP OTA firmware update mode (disconnects it from ESP-NOW).
    EnterOta {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Admin command: reboots the Receiver Hub into Wi-Fi SoftAP OTA mode (interrupts the active transport connection).
    EnterHubOta,
    /// Sends `LIST_DEVICES` to the Hub to refresh live telemetry (`device_updated` events) and returns cached `AckData::Devices`.
    ListDevices,
    /// Destructive admin command: removes box `1..=10` from the Receiver Hub NVS pairing table.
    Unregister {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Destructive admin command: wipes all paired boxes and Hub NVS entries (`RESET_ALL`).
    ResetAll,

    // --- Debug Escape Hatch & Test Mode Helper ---
    /// Advanced escape hatch: forwards one raw Hub v2 ASCII command line (`<= 127` bytes, no CR/LF/NUL).
    RawCommand {
        line: String,
    },
    /// Injects a virtual `pressed`, `released`, or `long_press` event for box `1..=20` (in Virtual Test Mode or on an active box of a connected Receiver Hub).
    EmulateEvent {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        event: EmulateEventKind,
    },

    // --- Receiver Hub v3.0 Radio & Multi-Device System ---
    /// Requests Receiver Hub firmware version and active radio info (channel, real MAC, pairing mode).
    HubInfo,
    /// Migrates Receiver Hub and paired v2 devices to Wi-Fi channel `1..=11`.
    SetChannel {
        #[schemars(range(min = 1, max = 11))]
        channel: u8,
    },
    /// Scans Wi-Fi channels `1..=11` and migrates the Receiver Hub to the cleanest channel.
    ScanChannel,
    /// Opens or locks new-device pairing on Receiver Hub v3.0.
    SetPairingMode {
        open: bool,
    },
    /// Triggers the `IDENTIFY` indicator (flash/beep) on any v2 device (`1..=20`).
    IdentifyDevice {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Unpairs any v2 device (`1..=20`) so it re-enters dynamic channel-hopping discovery.
    UnpairDevice {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },

    // --- ToyBomb Commands ---
    /// Sets ToyBomb countdown duration in seconds (persisted in device NVS).
    BombSetTime {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        duration_sec: u16,
    },
    /// Arms and starts (or resumes) ToyBomb countdown.
    BombStart {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Pauses ToyBomb countdown.
    BombStop {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Resets ToyBomb to `start` state.
    BombReset {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Requests live ToyBomb state.
    BombGetStatus {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Test Mode helper: simulates cutting the real defuse wire or fake trap wire on a virtual ToyBomb.
    EmulateBombWireCut {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        wire: BombWireKind,
    },

    // --- QuestBox Commands ---
    /// Requests live QuestBox state.
    QuestBoxGetStatus {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Pulses one or more QuestBox solenoid locks (`mask` bit 0 = lock 1..bit 7 = lock 8, clamped `<= 800 ms` on firmware).
    QuestBoxUnlockPulse {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        mask: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        duration_ms: Option<u16>,
    },
    /// Runs a safe sequential unlock across QuestBox locks matching `mask` (defaults to `0xFF`).
    QuestBoxUnlockSequence {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        mask: Option<u8>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pulse_ms: Option<u16>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        interval_ms: Option<u16>,
    },
    /// Immediately de-energizes all 8 QuestBox lock channels.
    QuestBoxLockAll {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Homes the QuestBox stepper lift to the bottom limit switch.
    QuestBoxMotorHome {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Moves the QuestBox stepper lift by a relative number of `steps`.
    QuestBoxMotorMove {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        steps: i32,
    },
    /// Moves the QuestBox stepper lift to an absolute `position` (`200..=21200`).
    QuestBoxMotorMoveTo {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        position: i32,
    },
    /// Emergency-stops QuestBox stepper motion.
    QuestBoxMotorStop {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Sets QuestBox NeoPixel ring LED mode and optional solid RGB color / duration.
    QuestBoxSetLed {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        mode: QuestBoxLedMode,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<RgbColor>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        duration_ms: Option<u16>,
    },
    /// Enables or disables automatic local lock unlocking when an authorized RFID card is scanned on QuestBox.
    QuestBoxRfidSetAutoUnlock {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        enabled: bool,
    },
    /// Adds or updates an authorized RFID card entry on QuestBox.
    QuestBoxRfidUpsertCard {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        uid: String,
        label: String,
        lock_mask: u8,
    },
    /// Removes an authorized RFID card entry on QuestBox by UID.
    QuestBoxRfidDeleteCard {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        uid: String,
    },
    /// Resets QuestBox authorized RFID cards to defaults.
    QuestBoxRfidResetCards {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Requests the full authorized RFID card list from QuestBox.
    QuestBoxRfidListCards {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    /// Test Mode helper: simulates scanning an RFID card on a virtual QuestBox.
    EmulateQuestBoxRfid {
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        uid: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        label: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        authorized: Option<bool>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        lock_mask: Option<u8>,
    },
}

const fn default_true() -> bool {
    true
}

impl ClientCommand {
    /// Returns the snake_case command type identifier.
    pub const fn command_name(&self) -> &'static str {
        match self {
            Self::Hello { .. } => "hello",
            Self::Ping => "ping",
            Self::GetState => "get_state",
            Self::ClaimControl { .. } => "claim_control",
            Self::ReleaseControl { .. } => "release_control",
            Self::ConfigBox { .. } => "config_box",
            Self::ConfigAll { .. } => "config_all",
            Self::SetColor { .. } => "set_color",
            Self::SetAnimation { .. } => "set_animation",
            Self::SetAnimationAll { .. } => "set_animation_all",
            Self::SetBrightness { .. } => "set_brightness",
            Self::SetParam { .. } => "set_param",
            Self::Flash { .. } => "flash",
            Self::Lock { .. } => "lock",
            Self::LockAll => "lock_all",
            Self::LockOthers { .. } => "lock_others",
            Self::Unlock { .. } => "unlock",
            Self::UnlockAll => "unlock_all",
            Self::PauseAll => "pause_all",
            Self::ResumeAll => "resume_all",
            Self::StageReady { .. } => "stage_ready",
            Self::StageGo { .. } => "stage_go",
            Self::RestoreStandby => "restore_standby",
            Self::HighlightWinner { .. } => "highlight_winner",
            Self::SoloActive { .. } => "solo_active",
            Self::Probe { .. } => "probe",
            Self::Unprobe => "unprobe",
            Self::Sleep { .. } => "sleep",
            Self::SetSleepTimeout { .. } => "set_sleep_timeout",
            Self::EnterOta { .. } => "enter_ota",
            Self::EnterHubOta => "enter_hub_ota",
            Self::ListDevices => "list_devices",
            Self::Unregister { .. } => "unregister",
            Self::ResetAll => "reset_all",
            Self::RawCommand { .. } => "raw_command",
            Self::EmulateEvent { .. } => "emulate_event",
            Self::HubInfo => "hub_info",
            Self::SetChannel { .. } => "set_channel",
            Self::ScanChannel => "scan_channel",
            Self::SetPairingMode { .. } => "set_pairing_mode",
            Self::IdentifyDevice { .. } => "identify_device",
            Self::UnpairDevice { .. } => "unpair_device",
            Self::BombSetTime { .. } => "bomb_set_time",
            Self::BombStart { .. } => "bomb_start",
            Self::BombStop { .. } => "bomb_stop",
            Self::BombReset { .. } => "bomb_reset",
            Self::BombGetStatus { .. } => "bomb_get_status",
            Self::EmulateBombWireCut { .. } => "emulate_bomb_wire_cut",
            Self::QuestBoxGetStatus { .. } => "quest_box_get_status",
            Self::QuestBoxUnlockPulse { .. } => "quest_box_unlock_pulse",
            Self::QuestBoxUnlockSequence { .. } => "quest_box_unlock_sequence",
            Self::QuestBoxLockAll { .. } => "quest_box_lock_all",
            Self::QuestBoxMotorHome { .. } => "quest_box_motor_home",
            Self::QuestBoxMotorMove { .. } => "quest_box_motor_move",
            Self::QuestBoxMotorMoveTo { .. } => "quest_box_motor_move_to",
            Self::QuestBoxMotorStop { .. } => "quest_box_motor_stop",
            Self::QuestBoxSetLed { .. } => "quest_box_set_led",
            Self::QuestBoxRfidSetAutoUnlock { .. } => "quest_box_rfid_set_auto_unlock",
            Self::QuestBoxRfidUpsertCard { .. } => "quest_box_rfid_upsert_card",
            Self::QuestBoxRfidDeleteCard { .. } => "quest_box_rfid_delete_card",
            Self::QuestBoxRfidResetCards { .. } => "quest_box_rfid_reset_cards",
            Self::QuestBoxRfidListCards { .. } => "quest_box_rfid_list_cards",
            Self::EmulateQuestBoxRfid { .. } => "emulate_quest_box_rfid",
        }
    }

    /// Returns `true` for hardware/simulator mutating commands requiring an active transport and lease.
    pub const fn requires_transport_and_lease(&self) -> bool {
        !matches!(
            self,
            Self::Hello { .. }
                | Self::Ping
                | Self::GetState
                | Self::ClaimControl { .. }
                | Self::ReleaseControl { .. }
        )
    }

    /// Returns whether `type_name` is a known `ClientCommand` discriminator.
    pub fn is_known_type(type_name: &str) -> bool {
        matches!(
            type_name,
            "hello"
                | "ping"
                | "get_state"
                | "claim_control"
                | "release_control"
                | "config_box"
                | "config_all"
                | "set_color"
                | "set_animation"
                | "set_animation_all"
                | "set_brightness"
                | "set_param"
                | "flash"
                | "lock"
                | "lock_all"
                | "lock_others"
                | "unlock"
                | "unlock_all"
                | "pause_all"
                | "resume_all"
                | "stage_ready"
                | "stage_go"
                | "restore_standby"
                | "highlight_winner"
                | "solo_active"
                | "probe"
                | "unprobe"
                | "sleep"
                | "set_sleep_timeout"
                | "enter_ota"
                | "enter_hub_ota"
                | "list_devices"
                | "unregister"
                | "reset_all"
                | "raw_command"
                | "emulate_event"
                | "hub_info"
                | "set_channel"
                | "scan_channel"
                | "set_pairing_mode"
                | "identify_device"
                | "unpair_device"
                | "bomb_set_time"
                | "bomb_start"
                | "bomb_stop"
                | "bomb_reset"
                | "bomb_get_status"
                | "emulate_bomb_wire_cut"
                | "quest_box_get_status"
                | "quest_box_unlock_pulse"
                | "quest_box_unlock_sequence"
                | "quest_box_lock_all"
                | "quest_box_motor_home"
                | "quest_box_motor_move"
                | "quest_box_motor_move_to"
                | "quest_box_motor_stop"
                | "quest_box_set_led"
                | "quest_box_rfid_set_auto_unlock"
                | "quest_box_rfid_upsert_card"
                | "quest_box_rfid_delete_card"
                | "quest_box_rfid_reset_cards"
                | "quest_box_rfid_list_cards"
                | "emulate_quest_box_rfid"
        )
    }
}

/// Structured protocol error codes returned in `ServerMessage::Error`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    Unauthorized,
    ControlHeldByAnother,
    InvalidParams,
    InvalidBoxId,
    NotConnected,
    TransportError,
    UnsupportedCommand,
    PayloadTooLarge,
}

/// Optional structured data returned inside `ServerMessage::Ack`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(untagged)]
pub enum AckData {
    /// Produced by `hello`: assigns `client_id` and delivers the initial `StateSnapshot`.
    Hello {
        client_id: String,
        state: Box<StateSnapshot>,
    },
    /// Produced by `ping`: returns `pong: true` and host Unix epoch milliseconds (`server_ts_ms`).
    Pong {
        pong: bool,
        server_ts_ms: u64,
    },
    /// Produced by `list_devices`: returns the cached `DeviceState[]` array while triggering live Hub refresh.
    Devices {
        devices: Vec<DeviceState>,
    },
    /// Produced by `claim_control`: returns the acquired `ControllerInfo` lease metadata.
    Controller(ControllerInfo),
    /// Produced by `get_state`: returns the complete cached `StateSnapshot`.
    State(Box<StateSnapshot>),
}

/// Driver -> Client reply and broadcast event envelope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage {
    Ack {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        req_id: Option<String>,
        command: String,
        ts_ms: u64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        data: Option<AckData>,
    },
    Error {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        req_id: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        command: Option<String>,
        code: ErrorCode,
        message: String,
        ts_ms: u64,
    },
    StateSnapshot {
        ts_ms: u64,
        #[serde(flatten)]
        state: StateSnapshot,
    },
    ButtonPressed {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    ButtonLockedAttempt {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    ButtonReleased {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    ButtonLongPress {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    DeviceConnected {
        ts_ms: u64,
        device: DeviceState,
        is_new: bool,
    },
    DeviceUpdated {
        ts_ms: u64,
        device: DeviceState,
    },
    DeviceUnregistered {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
    },
    TransportChanged {
        ts_ms: u64,
        transport: TransportStatus,
    },
    ControlChanged {
        ts_ms: u64,
        controller: Option<ControllerInfo>,
        reason: ControlChangeReason,
    },
    ControlRevoked {
        ts_ms: u64,
        new_controller: ControllerInfo,
    },
    SystemMessage {
        ts_ms: u64,
        message: String,
        severity: SystemSeverity,
    },
    RawRx {
        ts_ms: u64,
        line: String,
    },
    BombEvent {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        event: BombEventKind,
        state: ToyBombState,
    },
    QuestBoxRfidScanned {
        ts_ms: u64,
        #[schemars(range(min = 1, max = 20))]
        box_id: u8,
        scan: QuestBoxRfidScan,
    },
}

/// Top-level JSON parsing helper differentiating `unsupported_command` from `invalid_params`.
pub fn parse_client_message(raw_json: &str) -> Result<ClientMessage, (ErrorCode, String)> {
    let val: serde_json::Value = serde_json::from_str(raw_json)
        .map_err(|e| (ErrorCode::InvalidParams, format!("Invalid JSON: {e}")))?;

    let obj = val.as_object().ok_or_else(|| {
        (
            ErrorCode::InvalidParams,
            "Expected JSON object frame".to_string(),
        )
    })?;

    let type_name = obj
        .get("type")
        .and_then(|v| v.as_str())
        .ok_or_else(|| (ErrorCode::InvalidParams, "Missing string 'type' field".to_string()))?;

    if !ClientCommand::is_known_type(type_name) {
        return Err((
            ErrorCode::UnsupportedCommand,
            format!("Unsupported command type '{type_name}'"),
        ));
    }

    serde_json::from_value::<ClientMessage>(val)
        .map_err(|e| (ErrorCode::InvalidParams, format!("Invalid command parameters: {e}")))
}
