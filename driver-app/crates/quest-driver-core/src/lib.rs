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
pub mod ota;
pub mod registry;
pub mod server;
pub mod simulator;
pub mod transport;

pub use config::DriverConfig;
pub use engine::{ConnectedClientInfo, ConsoleCategory, ConsoleEntry, DriverEngine};
pub use server::{build_router, serve, BoundServer};
