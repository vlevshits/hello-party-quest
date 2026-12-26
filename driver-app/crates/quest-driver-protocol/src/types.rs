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

/// Origin source of a registered button box slot (`1..=10`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, Default)]
#[serde(rename_all = "snake_case")]
pub enum DeviceSource {
    #[default]
    Physical,
    Virtual,
    PhoneLan,
    PhoneHub,
}

/// Live state of a single paired, virtual, or smartphone Button Box (`box_id` `1..=10`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct DeviceState {
    /// Paired or virtual box identifier (`1..=10`).
    #[schemars(range(min = 1, max = 10))]
    pub box_id: u8,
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
    /// Box ID currently isolated by `probe` (`1..=10`), or `null` when not probing.
    #[schemars(range(min = 1, max = 10))]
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
