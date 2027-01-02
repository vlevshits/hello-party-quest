//! Quest Hub External Game-App Driver Protocol (`v1`).
//!
//! Pure contract types shared between `quest-driver-core`, `quest-driver-app`,
//! and Rust game clients.

pub mod messages;
pub mod schema;
pub mod types;

pub use messages::*;
pub use schema::*;
pub use types::*;

/// Active protocol version (`v1`).
pub const PROTOCOL_VERSION: u32 = 1;

/// Maximum paired ESP-NOW devices supported by Receiver Hub v3.0 (`MAX_DEVICES`).
pub const MAX_DEVICES: u8 = 20;

/// Receiver Hub serial/BLE line buffer size including trailing `\n` (`CMD_LINE_MAX_LEN`).
pub const CMD_LINE_MAX_LEN: usize = 256;

/// Maximum payload bytes allowed before `\n` in any Hub ASCII command.
pub const CMD_MAX_PAYLOAD_BYTES: usize = CMD_LINE_MAX_LEN - 1;

/// Default driver HTTP/WebSocket port.
pub const DEFAULT_SERVER_PORT: u16 = 4777;

/// Maximum inbound WebSocket text frame size (`64 KiB`).
pub const MAX_WS_FRAME_BYTES: usize = 65_536;

/// Deadline (ms) for non-loopback pending-hello WebSocket sockets to authenticate.
pub const PENDING_HELLO_TIMEOUT_MS: u64 = 5_000;

/// Default Hub per-box brightness (`DEFAULT_BOX_BRIGHTNESS`).
pub const DEFAULT_BOX_BRIGHTNESS: u8 = 200;

/// Default button box inactivity sleep timeout in minutes.
pub const DEFAULT_SLEEP_TIMEOUT_MIN: u8 = 10;

/// Maximum ESP32-C3 OTA firmware binary size (`min_spiffs.csv` `0x1E0000` slot).
pub const MAX_OTA_BINARY_BYTES: usize = 1_966_080;

/// ESP32 application image header magic byte.
pub const ESP32_IMAGE_MAGIC: u8 = 0xE9;
