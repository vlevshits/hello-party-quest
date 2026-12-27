use std::collections::BTreeMap;
use std::path::PathBuf;

use directories::ProjectDirs;
use quest_driver_protocol::{TransportKind, DEFAULT_SERVER_PORT, MAX_DEVICES};
use rand::Rng;
use serde::{Deserialize, Serialize};

/// Remembered last hardware target for auto-reconnect on startup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LastTransportConfig {
    pub kind: TransportKind,
    pub target: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
}

/// Persistent driver settings stored in `$CONFIG/QuestHubDriver/config.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct DriverConfig {
    pub server_port: u16,
    pub lan_enabled: bool,
    pub lan_pin: String,
    pub auto_reconnect: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_transport: Option<LastTransportConfig>,
    pub test_mode_box_count: u8,
    pub theme: String,
    #[serde(default = "default_language")]
    pub language: String,
    pub check_updates_on_startup: bool,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub box_names: BTreeMap<u8, String>,
    pub phone_lan_enabled: bool,
    pub phone_pin: String,
    pub phone_ap_ssid: String,
    pub phone_ap_password: String,
}

pub fn sanitize_box_name(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() {
        return None;
    }
    let clamped: String = trimmed.chars().take(32).collect();
    let final_str = clamped.trim().to_string();
    if final_str.is_empty() {
        None
    } else {
        Some(final_str)
    }
}

fn default_language() -> String {
    "en".to_string()
}

impl Default for DriverConfig {
    fn default() -> Self {
        Self {
            server_port: DEFAULT_SERVER_PORT,
            lan_enabled: false,
            lan_pin: generate_pin(),
            auto_reconnect: true,
            last_transport: None,
            test_mode_box_count: 4,
            theme: "dark".to_string(),
            language: default_language(),
            check_updates_on_startup: true,
            box_names: BTreeMap::new(),
            phone_lan_enabled: false,
            phone_pin: generate_pin(),
            phone_ap_ssid: DEFAULT_PHONE_AP_SSID.to_string(),
            phone_ap_password: generate_ap_password(),
        }
    }
}

pub const DEFAULT_PHONE_AP_SSID: &str = "QuestHub-Play";

impl DriverConfig {
    /// Generates a fresh 6-digit numeric LAN access PIN.
    pub fn regenerate_pin(&mut self) -> String {
        self.lan_pin = generate_pin();
        self.lan_pin.clone()
    }

    /// Generates a fresh 6-digit numeric LAN phone remote PIN.
    pub fn regenerate_phone_pin(&mut self) -> String {
        self.phone_pin = generate_pin();
        self.phone_pin.clone()
    }

    /// Generates a fresh 8-character lowercase alphanumeric WPA2 password.
    pub fn regenerate_ap_password(&mut self) -> String {
        self.phone_ap_password = generate_ap_password();
        self.phone_ap_password.clone()
    }

    /// Sets or clears a custom human-readable label for a button box (`1..=10`).
    pub fn set_box_name(&mut self, box_id: u8, name: Option<String>) {
        if !(1..=MAX_DEVICES).contains(&box_id) {
            return;
        }
        match sanitize_box_name(name.as_deref()) {
            Some(clean) => {
                self.box_names.insert(box_id, clean);
            }
            None => {
                self.box_names.remove(&box_id);
            }
        }
    }

    /// Returns the custom box name if configured, otherwise `Box <id>`.
    pub fn display_box_name(&self, box_id: u8) -> String {
        self.box_names
            .get(&box_id)
            .cloned()
            .unwrap_or_else(|| format!("Box {box_id}"))
    }

    /// Clamps numeric settings and custom box labels to valid bounds.
    pub fn normalize(&mut self) {
        if self.server_port < 1024 {
            self.server_port = DEFAULT_SERVER_PORT;
        }
        self.test_mode_box_count = self.test_mode_box_count.clamp(1, MAX_DEVICES);
        self.language = if self.language.trim().eq_ignore_ascii_case("ru") {
            "ru"
        } else {
            "en"
        }
        .to_string();
        if self.lan_pin.trim().is_empty() {
            self.lan_pin = generate_pin();
        }
        if self.phone_pin.trim().is_empty() {
            self.phone_pin = generate_pin();
        }
        let clean_ssid: String = self
            .phone_ap_ssid
            .trim()
            .chars()
            .filter(|c| c.is_ascii() && !c.is_ascii_control() && *c != ':')
            .take(31)
            .collect();
        self.phone_ap_ssid = if clean_ssid.is_empty() {
            DEFAULT_PHONE_AP_SSID.to_string()
        } else {
            clean_ssid
        };
        let clean_pass: String = self
            .phone_ap_password
            .trim()
            .chars()
            .filter(|c| c.is_ascii() && !c.is_ascii_control() && *c != ':')
            .take(32)
            .collect();
        self.phone_ap_password = if clean_pass.len() >= 8 {
            clean_pass
        } else {
            generate_ap_password()
        };
        let existing = std::mem::take(&mut self.box_names);
        for (id, raw) in existing {
            if (1..=MAX_DEVICES).contains(&id) {
                if let Some(clean) = sanitize_box_name(Some(&raw)) {
                    self.box_names.insert(id, clean);
                }
            }
        }
    }

    /// Returns the OS-standard config file path (`QuestHubDriver/config.json`).
    pub fn default_config_path() -> Option<PathBuf> {
        ProjectDirs::from("com", "QuestHub", "QuestHubDriver")
            .map(|dirs| dirs.config_dir().join("config.json"))
    }

    /// Loads config from `path`, or returns normalized defaults if missing.
    pub fn load_from_path(path: &std::path::Path) -> Self {
        let Ok(raw) = std::fs::read_to_string(path) else {
            return Self::default();
        };
        let mut cfg: Self = serde_json::from_str(&raw).unwrap_or_default();
        cfg.normalize();
        cfg
    }

    /// Persists config atomically to `path`.
    pub fn save_to_path(&self, path: &std::path::Path) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let json = serde_json::to_string_pretty(self)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        std::fs::write(path, json)
    }
}

/// Generates a random 6-digit PIN string (`100000..=999999`).
pub fn generate_pin() -> String {
    let mut rng = rand::thread_rng();
    format!("{:06}", rng.gen_range(100_000..=999_999u32))
}

/// Generates an 8-character lowercase alphanumeric WPA2 password.
pub fn generate_ap_password() -> String {
    const CHARSET: &[u8] = b"abcdefghjkmnpqrstuvwxyz23456789";
    let mut rng = rand::thread_rng();
    (0..8)
        .map(|_| {
            let idx = rng.gen_range(0..CHARSET.len());
            CHARSET[idx] as char
        })
        .collect()
}
