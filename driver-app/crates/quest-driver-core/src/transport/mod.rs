pub mod ble;
pub mod serial;

use std::time::Duration;

pub use ble::{list_ble_devices, BleDeviceInfo, BleSession};
pub use serial::{list_serial_ports, SerialPortInfo, SerialSession};

/// Receiver Hub emits a heartbeat every `3000 ms`; 3 missed heartbeats = link lost.
pub const HEARTBEAT_TIMEOUT: Duration = Duration::from_millis(9_000);

/// Capped exponential backoff schedule (`1s -> 2s -> 4s -> 8s -> 15s`).
pub fn reconnect_backoff(attempt: u32) -> Duration {
    let secs = match attempt {
        0 | 1 => 1,
        2 => 2,
        3 => 4,
        4 => 8,
        _ => 15,
    };
    Duration::from_secs(secs)
}

/// Active physical transport session handle (`GOT-004` compliant teardown).
#[derive(Default)]
pub enum ActiveTransportHandle {
    #[default]
    None,
    Serial(SerialSession),
    Ble(BleSession),
}

impl ActiveTransportHandle {
    pub async fn teardown(self) {
        match self {
            Self::None => {}
            Self::Serial(session) => session.teardown(),
            Self::Ble(session) => session.teardown().await,
        }
    }
}
