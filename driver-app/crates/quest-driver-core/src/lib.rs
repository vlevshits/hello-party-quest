//! Headless core engine for the Quest Hub Hardware Driver (`driver-app/`).
//!
//! Intentionally free of any UI or display-server dependencies so it can be
//! tested and embedded cleanly across macOS, Windows, and headless CI.

pub mod codec;
pub mod config;
pub mod engine;
pub mod lease;
pub mod llms;
pub mod mcp;
pub mod net_info;
pub mod ota;
pub mod phone_remote;
pub mod registry;
pub mod server;
pub mod simulator;
pub mod transport;
pub mod wire_v2;

pub use config::DriverConfig;
pub use engine::{ConnectedClientInfo, ConsoleCategory, ConsoleEntry, DriverEngine};
pub use net_info::{discover_lan_ipv4_addresses, LanAddress};
pub use ota::{hub_fw_meets_min, HubFwSupport, MIN_HUB_FW_PHONE_AP};
pub use phone_remote::REMOTE_HTML;
pub use server::{build_router, serve, BoundServer};
