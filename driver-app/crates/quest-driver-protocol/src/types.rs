use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// 24-bit RGB LED color.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct RgbColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

impl RgbColor {
    pub const fn new(r: u8, g: u8, b: u8) -> Self {
        Self { r, g, b }
    }
}

/// Hardware device kind matching `QuestDeviceKind` in `firmware/libs/quest_link/src/quest_wire.h`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum DeviceKind {
    #[default]
    ButtonBox,
    ToyBomb,
    QuestBox,
    Illumination,
    Unknown,
}

impl DeviceKind {
    pub const fn from_wire(v: u8) -> Self {
        match v {
            1 => Self::ButtonBox,
            2 => Self::ToyBomb,
            3 => Self::QuestBox,
            4 => Self::Illumination,
            _ => Self::Unknown,
        }
    }

    pub const fn to_wire(self) -> u8 {
        match self {
            Self::ButtonBox => 1,
            Self::ToyBomb => 2,
            Self::QuestBox => 3,
            Self::Illumination => 4,
            Self::Unknown => 0,
        }
    }

    pub const fn ota_ssid_prefix(self) -> &'static str {
        match self {
            Self::ButtonBox => "QuestHub-Box",
            Self::ToyBomb => "QuestHub-ToyBomb",
            Self::QuestBox => "QuestHub-QuestBox",
            Self::Illumination => "QuestHub-Lights",
            Self::Unknown => "QuestHub-Device",
        }
    }

    pub const fn display_label(self) -> &'static str {
        match self {
            Self::ButtonBox => "Button Box",
            Self::ToyBomb => "ToyBomb",
            Self::QuestBox => "QuestBox",
            Self::Illumination => "Illumination",
            Self::Unknown => "Device",
        }
    }
}

/// Receiver Hub v3.0 dynamic ESP-NOW radio metadata.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct HubRadioInfo {
    #[schemars(range(min = 1, max = 11))]
    pub channel: u8,
    pub mac: String,
    pub pairing_open: bool,
}

/// ToyBomb countdown game state (`0..=4`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum BombGameState {
    #[default]
    Start,
    Running,
    Success,
    Fail,
    Stopped,
}

impl BombGameState {
    pub const fn from_wire(v: u8) -> Self {
        match v {
            1 => Self::Running,
            2 => Self::Success,
            3 => Self::Fail,
            4 => Self::Stopped,
            _ => Self::Start,
        }
    }

    pub const fn to_wire(self) -> u8 {
        match self {
            Self::Start => 0,
            Self::Running => 1,
            Self::Success => 2,
            Self::Fail => 3,
            Self::Stopped => 4,
        }
    }
}

/// ToyBomb event classification (`0..=5`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum BombEventKind {
    #[default]
    Status,
    Armed,
    Disarmed,
    Exploded,
    Stopped,
    Reset,
}

impl BombEventKind {
    pub const fn from_wire(v: u8) -> Self {
        match v {
            1 => Self::Armed,
            2 => Self::Disarmed,
            3 => Self::Exploded,
            4 => Self::Stopped,
            5 => Self::Reset,
            _ => Self::Status,
        }
    }

    pub const fn to_wire(self) -> u8 {
        match self {
            Self::Status => 0,
            Self::Armed => 1,
            Self::Disarmed => 2,
            Self::Exploded => 3,
            Self::Stopped => 4,
            Self::Reset => 5,
        }
    }
}

/// Wire target for Virtual Test Mode ToyBomb wire-cut simulation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum BombWireKind {
    Real,
    Fake,
}

/// Live ToyBomb state snapshot attached to `DeviceState::bomb`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ToyBombState {
    pub state: BombGameState,
    pub duration_sec: u16,
    pub remaining_sec: u16,
    pub wire_real_intact: bool,
    pub wire_fake_intact: bool,
}

impl Default for ToyBombState {
    fn default() -> Self {
        Self {
            state: BombGameState::Start,
            duration_sec: 120,
            remaining_sec: 120,
            wire_real_intact: true,
            wire_fake_intact: true,
        }
    }
}

/// QuestBox NeoPixel ring LED mode (`LedMode` `0..=5`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum QuestBoxLedMode {
    #[default]
    Breathe,
    Unlocked,
    Denied,
    Moving,
    Calibrating,
    Solid,
}

impl QuestBoxLedMode {
    pub const fn from_wire(v: u8) -> Self {
        match v {
            1 => Self::Unlocked,
            2 => Self::Denied,
            3 => Self::Moving,
            4 => Self::Calibrating,
            5 => Self::Solid,
            _ => Self::Breathe,
        }
    }

    pub const fn to_wire(self) -> u8 {
        match self {
            Self::Breathe => 0,
            Self::Unlocked => 1,
            Self::Denied => 2,
            Self::Moving => 3,
            Self::Calibrating => 4,
            Self::Solid => 5,
        }
    }
}

/// Authorized RFID/NFC card configured on QuestBox.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct QuestBoxRfidCard {
    pub uid: String,
    pub label: String,
    pub lock_mask: u8,
}

/// Last RFID/NFC tag scan reported by QuestBox.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct QuestBoxRfidScan {
    pub uid: String,
    pub label: String,
    pub authorized: bool,
    pub lock_mask: u8,
}

/// Live QuestBox state snapshot attached to `DeviceState::quest_box`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct QuestBoxState {
    pub locks_energized_mask: u8,
    pub locks_cooldown_mask: u8,
    pub sequence_running: bool,
    pub motor_pos: i32,
    pub motor_calibrated: bool,
    pub motor_homing: bool,
    pub motor_moving: bool,
    pub limit_switch: bool,
    pub rfid_auto_unlock: bool,
    pub led_mode: QuestBoxLedMode,
    pub led_color: RgbColor,
    pub card_count: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_rfid: Option<QuestBoxRfidScan>,
    #[serde(default)]
    pub cards: Vec<QuestBoxRfidCard>,
}

impl Default for QuestBoxState {
    fn default() -> Self {
        Self {
            locks_energized_mask: 0,
            locks_cooldown_mask: 0,
            sequence_running: false,
            motor_pos: 200,
            motor_calibrated: false,
            motor_homing: false,
            motor_moving: false,
            limit_switch: false,
            rfid_auto_unlock: true,
            led_mode: QuestBoxLedMode::Breathe,
            led_color: RgbColor::new(0, 128, 255),
            card_count: 0,
            last_rfid: None,
            cards: Vec::new(),
        }
    }
}

/// LED animation mode mapped 1:1 to firmware `ButtonAnimMode` (`0..=10`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum AnimationMode {
    #[default]
    Breathing,
    Still,
    Circle,
    Rainbow,
    Sparkle,
    Pulse,
    Progress,
    Quadrants,
    Strobe,
    ChaseDual,
    Confetti,
}

impl AnimationMode {
    /// Returns the firmware enum index (`0..=10`).
    pub const fn firmware_index(self) -> u8 {
        match self {
            Self::Breathing => 0,
            Self::Still => 1,
            Self::Circle => 2,
            Self::Rainbow => 3,
            Self::Sparkle => 4,
            Self::Pulse => 5,
            Self::Progress => 6,
            Self::Quadrants => 7,
            Self::Strobe => 8,
            Self::ChaseDual => 9,
            Self::Confetti => 10,
        }
    }

    /// Returns the firmware ASCII token accepted by `parseAnimMode()` in `device_registry.cpp`.
    pub const fn as_firmware_str(self) -> &'static str {
        match self {
            Self::Breathing => "BREATHING",
            Self::Still => "STILL",
            Self::Circle => "CIRCLE",
            Self::Rainbow => "RAINBOW",
            Self::Sparkle => "SPARKLE",
            Self::Pulse => "PULSE",
            Self::Progress => "PROGRESS",
            Self::Quadrants => "QUADRANTS",
            Self::Strobe => "STROBE",
            Self::ChaseDual => "CHASE_DUAL",
            Self::Confetti => "CONFETTI",
        }
    }

    /// Parses a firmware ASCII animation name or numeric index (`0..=10`).
    pub fn from_firmware_str(raw: &str) -> Option<Self> {
        let token = raw.trim().to_ascii_uppercase();
        match token.as_str() {
            "BREATHING" | "0" => Some(Self::Breathing),
            "STILL" | "1" => Some(Self::Still),
            "CIRCLE" | "2" => Some(Self::Circle),
            "RAINBOW" | "3" => Some(Self::Rainbow),
            "SPARKLE" | "4" => Some(Self::Sparkle),
            "PULSE" | "5" => Some(Self::Pulse),
            "PROGRESS" | "6" => Some(Self::Progress),
            "QUADRANTS" | "7" => Some(Self::Quadrants),
            "STROBE" | "8" => Some(Self::Strobe),
            "CHASE_DUAL" | "9" => Some(Self::ChaseDual),
            "CONFETTI" | "10" => Some(Self::Confetti),
            _ => None,
        }
    }
}

/// Button box status mapped from `BOX_ID:<id>:STATUS:<...>`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum BoxStatus {
    #[default]
    Idle,
    Pressed,
    Locked,
    Unregistered,
}

/// Origin source of a registered device slot (`1..=20`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum DeviceSource {
    #[default]
    Physical,
    Virtual,
    PhoneLan,
    PhoneHub,
}

/// Live state of a single paired, virtual, or smartphone device (`box_id` `1..=20`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct DeviceState {
    /// Paired or virtual device identifier (`1..=20`).
    #[schemars(range(min = 1, max = 20))]
    pub box_id: u8,
    #[serde(default)]
    pub kind: DeviceKind,
    #[serde(default)]
    pub capabilities: u16,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default)]
    pub source: DeviceSource,
    pub online: bool,
    pub status: BoxStatus,
    pub locked: bool,
    pub color: RgbColor,
    pub animation: AnimationMode,
    /// Global/box LED ring brightness (`1..=255`, default `200`).
    #[schemars(range(min = 1, max = 255))]
    pub brightness: u8,
    pub anim_param: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fw_version: Option<String>,
    pub last_seen_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bomb: Option<ToyBombState>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quest_box: Option<QuestBoxState>,
}

/// Live status of the Receiver Hub's on-demand SoftAP (`QuestHub-Play`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
pub struct PhoneApStatus {
    pub active: bool,
    pub ssid: String,
    pub password: String,
    pub ip: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Transport connection lifecycle state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum TransportState {
    #[default]
    Disconnected,
    Connecting,
    Connected,
    Reconnecting,
    TestMode,
}

/// Active transport backend kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum TransportKind {
    #[default]
    None,
    Serial,
    Ble,
    TestMode,
}

/// Summary of the driver's transport link.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
pub struct TransportStatus {
    pub state: TransportState,
    pub kind: TransportKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    pub reconnect_attempt: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_rx_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hub_fw_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hub_radio: Option<HubRadioInfo>,
}

/// Metadata identifying the WebSocket client currently holding the Active Controller lease.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ControllerInfo {
    pub client_id: String,
    pub client_name: String,
    pub claimed_at_ms: u64,
}

/// Complete driver snapshot returned by `GET /state`, `get_state`, `hello`, and `state_snapshot`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct StateSnapshot {
    pub protocol_version: u32,
    pub driver_version: String,
    pub transport: TransportStatus,
    pub controller: Option<ControllerInfo>,
    pub test_mode: bool,
    pub paused: bool,
    /// Box ID currently isolated by `probe` (`1..=20`), or `null` when not probing.
    #[schemars(range(min = 1, max = 20))]
    pub probing_box_id: Option<u8>,
    pub devices: Vec<DeviceState>,
}

/// Unauthenticated response returned by `GET /health`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct HealthResponse {
    pub ok: bool,
    pub protocol_version: u32,
    pub driver_version: String,
    pub transport_connected: bool,
    pub transport_kind: TransportKind,
    pub test_mode: bool,
    pub auth_required: bool,
}

/// Virtual button event kind accepted by `emulate_event` / `emulate_button_event`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum EmulateEventKind {
    Pressed,
    Released,
    LongPress,
}

/// Reason a `control_changed` event was emitted.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum ControlChangeReason {
    Claimed,
    AutoClaimed,
    Forced,
    Released,
    Disconnected,
}

/// Severity classification for `system_message` events.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum SystemSeverity {
    Info,
    Warning,
    Error,
}
