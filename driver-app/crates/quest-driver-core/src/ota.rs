use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::Duration;

use directories::ProjectDirs;
use futures_util::Stream;
use quest_driver_protocol::{
    DeviceKind, DeviceSource, DeviceState, ServerMessage, StateSnapshot, TransportState,
    TransportStatus, ESP32_IMAGE_MAGIC, MAX_DEVICES, MAX_OTA_BINARY_BYTES,
};
use reqwest::header;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use thiserror::Error;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

use crate::engine::DriverEngine;

pub const DEFAULT_GITHUB_API_BASE: &str = "https://api.github.com";
pub const GITHUB_REPO_PATH: &str = "repos/vlevshits/hello-party-quest/releases";
pub const DEFAULT_SOFTAP_BASE_URL: &str = "http://192.168.4.1";
pub const RECEIVER_OTA_SSID: &str = "QuestHub-Receiver";
/// Minimum Receiver Hub firmware version required for on-demand SoftAP (`PHONE_AP:ON`).
pub const MIN_HUB_FW_PHONE_AP: (u32, u32) = (2, 3);

/// Result of checking whether the connected Receiver Hub firmware meets a feature requirement.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HubFwSupport {
    Supported,
    Unsupported {
        current: String,
        required: (u32, u32),
    },
    Unknown {
        required: (u32, u32),
    },
}

/// Evaluates whether `hub_fw_version` satisfies `required` `(major, minor)`.
pub fn hub_fw_meets_min(hub_fw_version: Option<&str>, required: (u32, u32)) -> HubFwSupport {
    let Some(raw) = hub_fw_version.map(str::trim).filter(|s| !s.is_empty()) else {
        return HubFwSupport::Unknown { required };
    };
    let Some(parsed) = parse_fw_major_minor(raw) else {
        return HubFwSupport::Unknown { required };
    };
    if parsed >= required {
        HubFwSupport::Supported
    } else {
        HubFwSupport::Unsupported {
            current: raw.trim_start_matches('v').to_string(),
            required,
        }
    }
}

#[derive(Debug, Error)]
pub enum OtaError {
    #[error("OTA updates are disabled while Virtual Test Mode is active")]
    TestModeActive,
    #[error("Active controller '{0}' holds the hardware lease; release or confirm takeover first")]
    ActiveControllerHeld(String),
    #[error("Invalid firmware binary: {0}")]
    InvalidBinary(String),
    #[error("Firmware SHA-256 checksum mismatch (expected {expected}, got {actual})")]
    ChecksumMismatch { expected: String, actual: String },
    #[error("Invalid firmware cache filename '{0}'")]
    InvalidFilename(String),
    #[error("No valid box IDs selected for update")]
    NoBoxesSelected,
    #[error("GitHub Releases request failed: {0}")]
    Network(String),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
}

/// Validates ESP32-C3 OTA `.bin` magic byte (`0xE9`), `min_spiffs.csv` size bound (`<= 1.9 MB`),
/// and optional SHA-256 digest.
pub fn validate_firmware_bytes(
    bytes: &[u8],
    expected_sha256: Option<&str>,
) -> Result<String, OtaError> {
    if bytes.len() < 32 {
        return Err(OtaError::InvalidBinary(format!(
            "binary too small ({} bytes < 32)",
            bytes.len()
        )));
    }
    if bytes.len() > MAX_OTA_BINARY_BYTES {
        return Err(OtaError::InvalidBinary(format!(
            "binary size {} exceeds 1.9 MB OTA partition limit ({MAX_OTA_BINARY_BYTES} bytes)",
            bytes.len()
        )));
    }
    if bytes[0] != ESP32_IMAGE_MAGIC {
        return Err(OtaError::InvalidBinary(format!(
            "missing ESP32 magic byte 0x{ESP32_IMAGE_MAGIC:02X} (found 0x{:02X})",
            bytes[0]
        )));
    }

    let actual_hex = hex::encode(Sha256::digest(bytes));
    if let Some(expected_raw) = expected_sha256 {
        let expected_clean = expected_raw
            .split_whitespace()
            .next()
            .unwrap_or("")
            .trim()
            .to_ascii_lowercase();
        if !expected_clean.is_empty() && expected_clean != actual_hex {
            return Err(OtaError::ChecksumMismatch {
                expected: expected_clean,
                actual: actual_hex,
            });
        }
    }
    Ok(actual_hex)
}

/// Rejects path traversal / directory separators before saving to `$CACHE/QuestHubDriver/firmware/`.
pub fn sanitize_cache_filename(name: &str) -> Result<String, OtaError> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err(OtaError::InvalidFilename(name.to_string()));
    }
    Ok(trimmed.to_string())
}

/// Parses `"v2.1"`, `"2.1"`, or `"firmware-button-box-v2.1.bin"` into `(major, minor)`.
pub fn parse_fw_major_minor(raw: &str) -> Option<(u32, u32)> {
    let bytes = raw.as_bytes();
    for i in 0..bytes.len() {
        if bytes[i].is_ascii_digit() {
            let tail = &raw[i..];
            let dot_pos = tail.find('.')?;
            let maj_str = &tail[..dot_pos];
            if !maj_str.chars().all(|c| c.is_ascii_digit()) {
                continue;
            }
            let after_dot = &tail[dot_pos + 1..];
            let min_digits: String = after_dot
                .chars()
                .take_while(|c| c.is_ascii_digit())
                .collect();
            if min_digits.is_empty() {
                continue;
            }
            if let (Ok(maj), Ok(min)) = (maj_str.parse::<u32>(), min_digits.parse::<u32>()) {
                return Some((maj, min));
            }
        }
    }
    None
}

pub fn is_newer_fw(current: Option<&str>, latest: (u32, u32)) -> bool {
    match current.and_then(parse_fw_major_minor) {
        Some(cur) => latest > cur,
        None => true,
    }
}

/// Returns `true` when an online physical button box needs a firmware update relative to `latest_box`.
pub fn box_has_available_update(
    dev: &DeviceState,
    latest_box: Option<&ButtonBoxRelease>,
) -> bool {
    dev.source == DeviceSource::Physical
        && dev.online
        && latest_box.is_some_and(|rel| {
            is_newer_fw(dev.fw_version.as_deref(), (rel.major, rel.minor))
        })
}

/// Returns `true` when the connected Receiver Hub reports a known `hub_fw_version` older than
/// `latest_receiver`. Pre-2.1 legacy Hubs without `hub_fw_version` cannot run wireless OTA.
pub fn receiver_has_available_update(
    transport: &TransportStatus,
    latest_receiver: Option<&ButtonBoxRelease>,
) -> bool {
    transport.state == TransportState::Connected
        && transport.hub_fw_version.as_deref().is_some_and(|cur| {
            latest_receiver.is_some_and(|rel| is_newer_fw(Some(cur), (rel.major, rel.minor)))
        })
}

/// Returns `true` when the connected hardware session has any available Hub or online Box update.
pub fn any_update_available(
    snap: &StateSnapshot,
    latest_box: Option<&ButtonBoxRelease>,
    latest_receiver: Option<&ButtonBoxRelease>,
) -> bool {
    !snap.test_mode
        && snap.transport.state == TransportState::Connected
        && (receiver_has_available_update(&snap.transport, latest_receiver)
            || snap
                .devices
                .iter()
                .any(|d| box_has_available_update(d, latest_box)))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ButtonBoxRelease {
    pub tag_name: String,
    pub version: String,
    pub major: u32,
    pub minor: u32,
    pub asset_name: String,
    pub download_url: String,
    pub size_bytes: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ReleaseCatalog {
    pub button_box: Option<ButtonBoxRelease>,
    pub receiver: Option<ButtonBoxRelease>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub toy_bomb: Option<ButtonBoxRelease>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quest_box: Option<ButtonBoxRelease>,
}

impl ReleaseCatalog {
    pub fn for_kind(&self, kind: DeviceKind) -> Option<&ButtonBoxRelease> {
        match kind {
            DeviceKind::ButtonBox => self.button_box.as_ref(),
            DeviceKind::ToyBomb => self.toy_bomb.as_ref(),
            DeviceKind::QuestBox => self.quest_box.as_ref(),
            _ => None,
        }
    }
}

/// Returns `true` when an online physical device (Button Box, ToyBomb, or QuestBox)
/// has a newer matching firmware release in `catalog`.
pub fn device_has_available_update(dev: &DeviceState, catalog: &ReleaseCatalog) -> bool {
    dev.source == DeviceSource::Physical
        && dev.online
        && catalog
            .for_kind(dev.kind)
            .is_some_and(|rel| is_newer_fw(dev.fw_version.as_deref(), (rel.major, rel.minor)))
}

/// Returns `true` when the connected hardware session has any available Hub or device update.
pub fn any_catalog_update_available(snap: &StateSnapshot, catalog: &ReleaseCatalog) -> bool {
    !snap.test_mode
        && snap.transport.state == TransportState::Connected
        && (receiver_has_available_update(&snap.transport, catalog.receiver.as_ref())
            || snap
                .devices
                .iter()
                .any(|d| device_has_available_update(d, catalog)))
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReleaseCatalogCheckResult {
    NotModified,
    Found {
        catalog: Box<ReleaseCatalog>,
        etag: Option<String>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReleaseCheckResult {
    NotModified,
    Found {
        release: Option<ButtonBoxRelease>,
        etag: Option<String>,
    },
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    size: u64,
    browser_download_url: String,
}

/// Checks GitHub Releases (`vlevshits/hello-party-quest`) for Button Box firmware assets,
/// caches validated `.bin` files locally, and supports ETag conditional fetches.
#[derive(Debug, Clone)]
pub struct GitHubReleaseClient {
    api_base_url: String,
    cache_dir: PathBuf,
    http: reqwest::Client,
}

impl GitHubReleaseClient {
    pub fn new(api_base_url: impl Into<String>, cache_dir: Option<PathBuf>) -> Self {
        let resolved_cache = cache_dir.unwrap_or_else(|| {
            ProjectDirs::from("com", "QuestHub", "QuestHubDriver")
                .map(|d| d.cache_dir().join("firmware"))
                .unwrap_or_else(|| std::env::temp_dir().join("QuestHubDriver-firmware"))
        });
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            api_base_url: api_base_url.into().trim_end_matches('/').to_string(),
            cache_dir: resolved_cache,
            http,
        }
    }

    pub fn cache_dir(&self) -> &Path {
        &self.cache_dir
    }

    pub async fn check_latest_button_box_release(
        &self,
        etag: Option<&str>,
    ) -> Result<ReleaseCheckResult, OtaError> {
        match self.check_latest_releases(etag).await? {
            ReleaseCatalogCheckResult::NotModified => Ok(ReleaseCheckResult::NotModified),
            ReleaseCatalogCheckResult::Found { catalog, etag } => Ok(ReleaseCheckResult::Found {
                release: catalog.button_box,
                etag,
            }),
        }
    }

    pub async fn check_latest_releases(
        &self,
        etag: Option<&str>,
    ) -> Result<ReleaseCatalogCheckResult, OtaError> {
        let url = format!("{}/{GITHUB_REPO_PATH}", self.api_base_url);
        let mut req = self
            .http
            .get(&url)
            .header(header::ACCEPT, "application/vnd.github+json")
            .header(header::USER_AGENT, "QuestHubDriver");
        if let Some(tag) = etag {
            req = req.header(header::IF_NONE_MATCH, tag);
        }

        let resp = req
            .send()
            .await
            .map_err(|e| OtaError::Network(e.to_string()))?;

        if resp.status() == reqwest::StatusCode::NOT_MODIFIED {
            return Ok(ReleaseCatalogCheckResult::NotModified);
        }
        if !resp.status().is_success() {
            return Err(OtaError::Network(format!("GitHub HTTP {}", resp.status())));
        }

        let new_etag = resp
            .headers()
            .get(header::ETAG)
            .and_then(|v| v.to_str().ok())
            .map(ToOwned::to_owned);

        let releases: Vec<GhRelease> = resp
            .json()
            .await
            .map_err(|e| OtaError::Network(format!("Invalid GitHub JSON: {e}")))?;

        let mut best_box: Option<ButtonBoxRelease> = None;
        let mut best_rx: Option<ButtonBoxRelease> = None;
        let mut best_bomb: Option<ButtonBoxRelease> = None;
        let mut best_qbox: Option<ButtonBoxRelease> = None;
        for rel in releases.into_iter().filter(|r| !r.draft) {
            if let Some(candidate) = Self::match_release_asset(&rel, |lower| {
                lower.ends_with(".bin")
                    && !lower.contains("factory")
                    && (lower.contains("button-box")
                        || lower.contains("button_box")
                        || lower.starts_with("firmware-box"))
            }) {
                if best_box
                    .as_ref()
                    .is_none_or(|b| (candidate.major, candidate.minor) > (b.major, b.minor))
                {
                    best_box = Some(candidate);
                }
            }

            if let Some(candidate) = Self::match_release_asset(&rel, |lower| {
                lower.ends_with(".bin")
                    && !lower.contains("factory")
                    && lower.contains("receiver")
            }) {
                if best_rx
                    .as_ref()
                    .is_none_or(|b| (candidate.major, candidate.minor) > (b.major, b.minor))
                {
                    best_rx = Some(candidate);
                }
            }

            if let Some(candidate) = Self::match_release_asset(&rel, |lower| {
                lower.ends_with(".bin")
                    && !lower.contains("factory")
                    && (lower.contains("toy-bomb") || lower.contains("toy_bomb"))
            }) {
                if best_bomb
                    .as_ref()
                    .is_none_or(|b| (candidate.major, candidate.minor) > (b.major, b.minor))
                {
                    best_bomb = Some(candidate);
                }
            }

            if let Some(candidate) = Self::match_release_asset(&rel, |lower| {
                lower.ends_with(".bin")
                    && !lower.contains("factory")
                    && (lower.contains("quest-box") || lower.contains("quest_box"))
            }) {
                if best_qbox
                    .as_ref()
                    .is_none_or(|b| (candidate.major, candidate.minor) > (b.major, b.minor))
                {
                    best_qbox = Some(candidate);
                }
            }
        }

        Ok(ReleaseCatalogCheckResult::Found {
            catalog: Box::new(ReleaseCatalog {
                button_box: best_box,
                receiver: best_rx,
                toy_bomb: best_bomb,
                quest_box: best_qbox,
            }),
            etag: new_etag,
        })
    }

    fn match_release_asset<P>(rel: &GhRelease, mut predicate: P) -> Option<ButtonBoxRelease>
    where
        P: FnMut(&str) -> bool,
    {
        let bin_asset = rel
            .assets
            .iter()
            .find(|a| predicate(&a.name.to_ascii_lowercase()))?;

        let (maj, min) = parse_fw_major_minor(&bin_asset.name)
            .or_else(|| parse_fw_major_minor(&rel.tag_name))?;

        let exact_sha_name = format!("{}.sha256", bin_asset.name);
        let sha_count = rel
            .assets
            .iter()
            .filter(|a| a.name.to_ascii_lowercase().ends_with(".sha256"))
            .count();
        let sha_asset = rel
            .assets
            .iter()
            .find(|a| a.name == exact_sha_name)
            .or_else(|| {
                if sha_count == 1 {
                    rel.assets
                        .iter()
                        .find(|a| a.name.to_ascii_lowercase().ends_with(".sha256"))
                } else {
                    None
                }
            });

        Some(ButtonBoxRelease {
            tag_name: rel.tag_name.clone(),
            version: format!("{maj}.{min}"),
            major: maj,
            minor: min,
            asset_name: bin_asset.name.clone(),
            download_url: bin_asset.browser_download_url.clone(),
            size_bytes: bin_asset.size,
            sha256_url: sha_asset.map(|s| s.browser_download_url.clone()),
        })
    }

    pub async fn download_release_binary(
        &self,
        release: &ButtonBoxRelease,
    ) -> Result<(PathBuf, Vec<u8>), OtaError> {
        let safe_name = sanitize_cache_filename(&release.asset_name)?;
        let expected_sha = if let Some(sha_url) = &release.sha256_url {
            let resp = self
                .http
                .get(sha_url)
                .header(header::USER_AGENT, "QuestHubDriver")
                .send()
                .await
                .map_err(|e| OtaError::Network(format!("SHA-256 download error: {e}")))?;
            if !resp.status().is_success() {
                return Err(OtaError::Network(format!(
                    "SHA-256 asset HTTP {}",
                    resp.status()
                )));
            }
            Some(
                resp.text()
                    .await
                    .map_err(|e| OtaError::Network(e.to_string()))?,
            )
        } else {
            None
        };

        let bin_resp = self
            .http
            .get(&release.download_url)
            .header(header::USER_AGENT, "QuestHubDriver")
            .send()
            .await
            .map_err(|e| OtaError::Network(format!("Binary download error: {e}")))?;
        if !bin_resp.status().is_success() {
            return Err(OtaError::Network(format!(
                "Binary download HTTP {}",
                bin_resp.status()
            )));
        }

        let bytes = bin_resp
            .bytes()
            .await
            .map_err(|e| OtaError::Network(e.to_string()))?
            .to_vec();

        validate_firmware_bytes(&bytes, expected_sha.as_deref())?;

        tokio::fs::create_dir_all(&self.cache_dir).await?;
        let dest = self.cache_dir.join(safe_name);
        tokio::fs::write(&dest, &bytes).await?;
        Ok((dest, bytes))
    }
}

/// Abstraction over OS Wi-Fi switching so sequential SoftAP OTA can be tested headlessly.
pub trait WifiController: Send + Sync {
    fn current_ssid<'a>(
        &'a self,
    ) -> Pin<Box<dyn std::future::Future<Output = Option<String>> + Send + 'a>>;

    fn join_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send + 'a>>;

    fn restore_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send + 'a>>;
}

/// Default macOS (`networksetup`) / Windows (`netsh wlan`) Wi-Fi controller.
#[derive(Debug, Default)]
pub struct OsWifiController;

impl WifiController for OsWifiController {
    fn current_ssid<'a>(
        &'a self,
    ) -> Pin<Box<dyn std::future::Future<Output = Option<String>> + Send + 'a>> {
        Box::pin(async move { os_current_ssid().await })
    }

    fn join_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send + 'a>> {
        let ssid_owned = ssid.to_string();
        Box::pin(async move { os_join_network(&ssid_owned).await })
    }

    fn restore_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send + 'a>> {
        let ssid_owned = ssid.to_string();
        Box::pin(async move { os_join_network(&ssid_owned).await })
    }
}

#[cfg(target_os = "macos")]
async fn macos_wifi_device() -> String {
    let out = tokio::process::Command::new("networksetup")
        .arg("-listallhardwareports")
        .output()
        .await;
    if let Ok(output) = out {
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut saw_wifi = false;
        for line in stdout.lines() {
            let trimmed = line.trim();
            if trimmed.contains("Hardware Port: Wi-Fi")
                || trimmed.contains("Hardware Port: AirPort")
            {
                saw_wifi = true;
            } else if saw_wifi {
                if let Some(dev) = trimmed.strip_prefix("Device:") {
                    return dev.trim().to_string();
                }
                if trimmed.is_empty() {
                    saw_wifi = false;
                }
            }
        }
    }
    "en0".to_string()
}

async fn os_current_ssid() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        let dev = macos_wifi_device().await;
        let out = tokio::process::Command::new("networksetup")
            .args(["-getairportnetwork", &dev])
            .output()
            .await
            .ok()?;
        let stdout = String::from_utf8_lossy(&out.stdout);
        stdout
            .split("Current Wi-Fi Network:")
            .nth(1)
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    }
    #[cfg(target_os = "windows")]
    {
        let out = tokio::process::Command::new("netsh")
            .args(["wlan", "show", "interfaces"])
            .output()
            .await
            .ok()?;
        let stdout = String::from_utf8_lossy(&out.stdout);
        for line in stdout.lines() {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("SSID") {
                if let Some((_, val)) = rest.split_once(':') {
                    let ssid = val.trim();
                    if !ssid.is_empty() {
                        return Some(ssid.to_string());
                    }
                }
            }
        }
        None
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        None
    }
}

async fn os_join_network(ssid: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let dev = macos_wifi_device().await;
        let out = tokio::process::Command::new("networksetup")
            .args(["-setairportnetwork", &dev, ssid])
            .output()
            .await
            .map_err(|e| format!("networksetup failed: {e}"))?;
        if out.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
    #[cfg(target_os = "windows")]
    {
        let escaped = ssid
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;");
        let profile_xml = format!(
            r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{escaped}</name>
  <SSIDConfig><SSID><name>{escaped}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>manual</connectionMode>
  <MSM><security><authEncryption><authentication>open</authentication><encryption>none</encryption><useOneX>false</useOneX></authEncryption></security></MSM>
</WLANProfile>"#
        );
        let xml_path = std::env::temp_dir().join(format!("questhub-{}.xml", uuid::Uuid::new_v4()));
        tokio::fs::write(&xml_path, profile_xml)
            .await
            .map_err(|e| format!("Failed to write WLAN profile: {e}"))?;
        let add_out = tokio::process::Command::new("netsh")
            .args(["wlan", "add", "profile"])
            .arg(format!("filename={}", xml_path.display()))
            .output()
            .await;
        let _ = tokio::fs::remove_file(&xml_path).await;
        let add_ok = add_out.map(|o| o.status.success()).unwrap_or(false);
        if !add_ok {
            return Err(format!("netsh wlan add profile failed for {ssid}"));
        }
        let conn = tokio::process::Command::new("netsh")
            .args(["wlan", "connect", &format!("name={ssid}")])
            .output()
            .await
            .map_err(|e| format!("netsh wlan connect failed: {e}"))?;
        if conn.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&conn.stderr).trim().to_string())
        }
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = ssid;
        Err("Automatic Wi-Fi switching is only implemented on macOS and Windows".to_string())
    }
}

/// Streams a sized `multipart/form-data` payload (`Content-Length` explicitly set so
/// `firmware/devices/button-box/src/ota_mode.cpp` renders LED upload `%`).
pub async fn upload_firmware_to_box<F>(
    http: &reqwest::Client,
    ota_base_url: &str,
    filename: &str,
    firmware_bytes: &[u8],
    mut on_progress: F,
) -> Result<(), String>
where
    F: FnMut(u8) + Send,
{
    let boundary = format!("----QuestHubBoundary{}", uuid::Uuid::new_v4().simple());
    let head = format!(
        "--{boundary}\r\nContent-Disposition: form-data; name=\"firmware\"; filename=\"{filename}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
    );
    let tail = format!("\r\n--{boundary}--\r\n");

    let mut payload = Vec::with_capacity(head.len() + firmware_bytes.len() + tail.len());
    payload.extend_from_slice(head.as_bytes());
    payload.extend_from_slice(firmware_bytes);
    payload.extend_from_slice(tail.as_bytes());

    let total_len = payload.len();
    on_progress(0);

    let (tx, rx) = mpsc::channel::<Result<Vec<u8>, std::io::Error>>(16);
    let (prog_tx, mut prog_rx) = mpsc::channel::<u8>(32);

    tokio::spawn(async move {
        let mut sent = 0usize;
        let mut last_pct = 0u8;
        for chunk in payload.chunks(16_384) {
            sent += chunk.len();
            if tx.send(Ok(chunk.to_vec())).await.is_err() {
                break;
            }
            let pct = ((sent * 100) / total_len.max(1)).min(100) as u8;
            if pct != last_pct {
                last_pct = pct;
                let _ = prog_tx.try_send(pct);
            }
        }
    });

    struct ChannelStream(mpsc::Receiver<Result<Vec<u8>, std::io::Error>>);
    impl Stream for ChannelStream {
        type Item = Result<Vec<u8>, std::io::Error>;
        fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
            self.0.poll_recv(cx)
        }
    }

    let url = format!("{}/update", ota_base_url.trim_end_matches('/'));
    let req_fut = http
        .post(&url)
        .header(
            header::CONTENT_TYPE,
            format!("multipart/form-data; boundary={boundary}"),
        )
        .header(header::CONTENT_LENGTH, total_len)
        .body(reqwest::Body::wrap_stream(ChannelStream(rx)))
        .send();
    tokio::pin!(req_fut);

    let resp = loop {
        tokio::select! {
            pct = prog_rx.recv() => {
                if let Some(p) = pct {
                    on_progress(p);
                }
            }
            res = &mut req_fut => {
                while let Ok(p) = prog_rx.try_recv() {
                    on_progress(p);
                }
                break res.map_err(|e| format!("OTA HTTP upload error: {e}"))?;
            }
        }
    };

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Box OTA rejected upload ({status}): {text}"));
    }
    on_progress(100);
    Ok(())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OtaBoxPhase {
    EnteringOta,
    JoiningWifi { ssid: String },
    AwaitingManualWifi { ssid: String },
    Uploading { percent: u8 },
    VerifyingReboot,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OtaBoxOutcome {
    Updated { fw_version: Option<String> },
    Failed { error: String },
    Skipped,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OtaBoxResult {
    pub box_id: u8,
    pub outcome: OtaBoxOutcome,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum OtaProgressEvent {
    Started { total_boxes: usize },
    BoxPhase { box_id: u8, phase: OtaBoxPhase },
    BoxFinished { result: OtaBoxResult },
    Completed { results: Vec<OtaBoxResult>, cancelled: bool },
}

#[derive(Debug, Clone)]
pub struct BulkOtaConfig {
    pub box_ids: Vec<u8>,
    pub firmware_filename: String,
    pub firmware_bytes: Vec<u8>,
    pub expected_sha256: Option<String>,
    pub target_version: Option<String>,
    pub device_kinds: HashMap<u8, DeviceKind>,
    pub firmware_by_kind: HashMap<DeviceKind, (String, Vec<u8>)>,
    pub target_version_by_kind: HashMap<DeviceKind, String>,
    pub force_release_controller: bool,
    pub ota_base_url: String,
    pub softap_poll_interval: Duration,
    pub softap_wait_timeout: Duration,
    pub reboot_verify_timeout: Duration,
}

impl BulkOtaConfig {
    pub fn new(box_ids: Vec<u8>, firmware_filename: String, firmware_bytes: Vec<u8>) -> Self {
        Self {
            box_ids,
            firmware_filename,
            firmware_bytes,
            expected_sha256: None,
            target_version: None,
            device_kinds: HashMap::new(),
            firmware_by_kind: HashMap::new(),
            target_version_by_kind: HashMap::new(),
            force_release_controller: false,
            ota_base_url: DEFAULT_SOFTAP_BASE_URL.to_string(),
            softap_poll_interval: Duration::from_millis(500),
            softap_wait_timeout: Duration::from_secs(45),
            reboot_verify_timeout: Duration::from_secs(25),
        }
    }
}

/// Orchestrates Sequential Bulk Auto-OTA (`ENTER_OTA:<id>` -> Wi-Fi / Guided fallback ->
/// sized `POST /update` -> Hub reboot/FW verification -> original Wi-Fi restore).
pub async fn run_bulk_ota(
    engine: Arc<DriverEngine>,
    wifi: &dyn WifiController,
    cfg: BulkOtaConfig,
    cancel: CancellationToken,
    progress_tx: Option<mpsc::Sender<OtaProgressEvent>>,
) -> Result<Vec<OtaBoxResult>, OtaError> {
    let snap = engine.snapshot();
    if snap.test_mode {
        return Err(OtaError::TestModeActive);
    }
    if let Some(ctrl) = snap.controller {
        if cfg.force_release_controller {
            let _ = engine.force_release_control().await;
        } else {
            return Err(OtaError::ActiveControllerHeld(ctrl.client_name));
        }
    }

    let queue: Vec<u8> = cfg
        .box_ids
        .iter()
        .copied()
        .filter(|id| (1..=MAX_DEVICES).contains(id))
        .collect();
    if queue.is_empty() {
        return Err(OtaError::NoBoxesSelected);
    }

    if !cfg.firmware_bytes.is_empty() {
        validate_firmware_bytes(&cfg.firmware_bytes, cfg.expected_sha256.as_deref())?;
    }
    for bytes in cfg.firmware_by_kind.values().map(|(_, b)| b) {
        validate_firmware_bytes(bytes, None)?;
    }

    let original_ssid = wifi.current_ssid().await;
    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    if let Some(tx) = &progress_tx {
        let _ = tx
            .send(OtaProgressEvent::Started {
                total_boxes: queue.len(),
            })
            .await;
    }

    let mut results = Vec::with_capacity(queue.len());

    for (idx, &box_id) in queue.iter().enumerate() {
        if cancel.is_cancelled() {
            for &rem_id in &queue[idx..] {
                results.push(OtaBoxResult {
                    box_id: rem_id,
                    outcome: OtaBoxOutcome::Skipped,
                });
            }
            break;
        }

        let outcome = process_single_box_ota(
            &engine,
            wifi,
            &http,
            &cfg,
            box_id,
            &cancel,
            progress_tx.as_ref(),
        )
        .await;

        let res = OtaBoxResult { box_id, outcome };
        if let Some(tx) = &progress_tx {
            let _ = tx
                .send(OtaProgressEvent::BoxFinished {
                    result: res.clone(),
                })
                .await;
        }
        results.push(res);
    }

    if let Some(ssid) = &original_ssid {
        let _ = wifi.restore_network(ssid).await;
    }

    if let Some(tx) = &progress_tx {
        let _ = tx
            .send(OtaProgressEvent::Completed {
                results: results.clone(),
                cancelled: cancel.is_cancelled(),
            })
            .await;
    }

    Ok(results)
}

async fn process_single_box_ota(
    engine: &Arc<DriverEngine>,
    wifi: &dyn WifiController,
    http: &reqwest::Client,
    cfg: &BulkOtaConfig,
    box_id: u8,
    cancel: &CancellationToken,
    progress_tx: Option<&mpsc::Sender<OtaProgressEvent>>,
) -> OtaBoxOutcome {
    let emit_phase = |phase: OtaBoxPhase| async move {
        if let Some(tx) = progress_tx {
            let _ = tx.send(OtaProgressEvent::BoxPhase { box_id, phase }).await;
        }
    };

    emit_phase(OtaBoxPhase::EnteringOta).await;
    let mut events_rx = engine.subscribe_events();
    if let Err(err) = engine.send_internal_hub_line(&format!("ENTER_OTA:{box_id}")).await {
        return OtaBoxOutcome::Failed { error: err };
    }

    let kind = cfg
        .device_kinds
        .get(&box_id)
        .copied()
        .unwrap_or(DeviceKind::ButtonBox);
    let (fw_filename, fw_bytes): (&str, &[u8]) = match cfg.firmware_by_kind.get(&kind) {
        Some((name, bytes)) => (name.as_str(), bytes.as_slice()),
        None => (cfg.firmware_filename.as_str(), cfg.firmware_bytes.as_slice()),
    };
    if fw_bytes.is_empty() {
        return OtaBoxOutcome::Failed {
            error: format!("No firmware image provided for {}", kind.display_label()),
        };
    }
    let target_ver = cfg
        .target_version_by_kind
        .get(&kind)
        .or(cfg.target_version.as_ref());

    let ssid = format!("{}-{box_id}", kind.ota_ssid_prefix());
    emit_phase(OtaBoxPhase::JoiningWifi { ssid: ssid.clone() }).await;

    if wifi.join_network(&ssid).await.is_err() {
        emit_phase(OtaBoxPhase::AwaitingManualWifi { ssid: ssid.clone() }).await;
    }

    // Poll GET / until SoftAP web server is reachable
    let root_url = format!("{}/", cfg.ota_base_url.trim_end_matches('/'));
    let wait_deadline = tokio::time::Instant::now() + cfg.softap_wait_timeout;
    loop {
        if cancel.is_cancelled() {
            return OtaBoxOutcome::Skipped;
        }
        if let Ok(resp) = http.get(&root_url).timeout(Duration::from_secs(2)).send().await {
            if resp.status().is_success() {
                break;
            }
        }
        if tokio::time::Instant::now() >= wait_deadline {
            return OtaBoxOutcome::Failed {
                error: format!("Timed out waiting for SoftAP '{ssid}' at {root_url}"),
            };
        }
        tokio::select! {
            _ = cancel.cancelled() => return OtaBoxOutcome::Skipped,
            _ = tokio::time::sleep(cfg.softap_poll_interval) => {}
        }
    }

    // Upload firmware with sized Content-Length and live progress
    emit_phase(OtaBoxPhase::Uploading { percent: 0 }).await;
    let upload_res = upload_firmware_to_box(
        http,
        &cfg.ota_base_url,
        fw_filename,
        fw_bytes,
        |pct| {
            if let Some(tx) = progress_tx {
                let _ = tx.try_send(OtaProgressEvent::BoxPhase {
                    box_id,
                    phase: OtaBoxPhase::Uploading { percent: pct },
                });
            }
        },
    )
    .await;

    if let Err(err) = upload_res {
        return OtaBoxOutcome::Failed { error: err };
    }

    // Wait for box reboot & Hub telemetry verification
    emit_phase(OtaBoxPhase::VerifyingReboot).await;
    let verify_deadline = tokio::time::Instant::now() + cfg.reboot_verify_timeout;
    let mut saw_connected = false;

    loop {
        let remaining = verify_deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            return if saw_connected && target_ver.is_none() {
                OtaBoxOutcome::Updated { fw_version: None }
            } else {
                OtaBoxOutcome::Failed {
                    error: format!("Timed out verifying reboot of Box {box_id} on Receiver Hub"),
                }
            };
        }

        tokio::select! {
            _ = cancel.cancelled() => return OtaBoxOutcome::Skipped,
            _ = tokio::time::sleep(remaining) => {}
            ev = events_rx.recv() => {
                if let Ok(msg) = ev {
                    match msg {
                        ServerMessage::DeviceConnected { device, .. } if device.box_id == box_id => {
                            saw_connected = true;
                            if let Some(target) = target_ver {
                                if device.fw_version.as_deref() == Some(target.as_str()) {
                                    return OtaBoxOutcome::Updated { fw_version: device.fw_version };
                                }
                            } else if device.fw_version.is_some() {
                                return OtaBoxOutcome::Updated { fw_version: device.fw_version };
                            }
                        }
                        ServerMessage::DeviceUpdated { device, .. } if device.box_id == box_id => {
                            if let Some(target) = target_ver {
                                if device.fw_version.as_deref() == Some(target.as_str()) {
                                    return OtaBoxOutcome::Updated { fw_version: device.fw_version };
                                }
                            } else if saw_connected {
                                return OtaBoxOutcome::Updated { fw_version: device.fw_version };
                            }
                        }
                        _ => {}
                    }
                }
            }
        }
    }
}

#[derive(Debug, Clone)]
pub struct ReceiverOtaConfig {
    pub firmware_bytes: Vec<u8>,
    pub firmware_filename: String,
    pub expected_sha256: Option<String>,
    pub expected_version: Option<(u32, u32)>,
    pub force_release_controller: bool,
    pub ota_base_url: String,
    pub enter_ap_delay: Duration,
    pub softap_poll_interval: Duration,
    pub manual_wifi_timeout: Duration,
    pub reconnect_timeout: Duration,
}

impl ReceiverOtaConfig {
    pub fn new(firmware_filename: String, firmware_bytes: Vec<u8>) -> Self {
        Self {
            firmware_bytes,
            firmware_filename,
            expected_sha256: None,
            expected_version: None,
            force_release_controller: false,
            ota_base_url: DEFAULT_SOFTAP_BASE_URL.to_string(),
            enter_ap_delay: Duration::from_millis(1200),
            softap_poll_interval: Duration::from_millis(500),
            manual_wifi_timeout: Duration::from_secs(120),
            reconnect_timeout: Duration::from_secs(45),
        }
    }
}

/// Orchestrates Receiver Hub wireless OTA (`ENTER_HUB_OTA` -> SoftAP `'QuestHub-Receiver'` ->
/// sized `POST /update` -> original Wi-Fi restore -> Hub reconnect & `HUB_FW` verification).
pub async fn run_receiver_ota<W, F>(
    engine: Arc<DriverEngine>,
    wifi: &W,
    cfg: ReceiverOtaConfig,
    cancel: CancellationToken,
    mut on_phase: F,
) -> Result<OtaBoxOutcome, OtaError>
where
    W: WifiController + Sync,
    F: FnMut(OtaBoxPhase) + Send,
{
    let snap = engine.snapshot();
    if snap.test_mode {
        return Err(OtaError::TestModeActive);
    }
    if let Some(ctrl) = snap.controller {
        if cfg.force_release_controller {
            let _ = engine.force_release_control().await;
        } else {
            return Err(OtaError::ActiveControllerHeld(ctrl.client_name));
        }
    }

    validate_firmware_bytes(&cfg.firmware_bytes, cfg.expected_sha256.as_deref())?;

    let original_ssid = wifi.current_ssid().await;
    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    on_phase(OtaBoxPhase::EnteringOta);
    let mut events_rx = engine.subscribe_events();
    let enter_reply = engine
        .execute_operator_command(quest_driver_protocol::ClientCommand::EnterHubOta)
        .await;
    if let ServerMessage::Error { message, .. } = enter_reply {
        return Ok(OtaBoxOutcome::Failed { error: message });
    }

    let upload_outcome = async {
        if !cfg.enter_ap_delay.is_zero() {
            tokio::select! {
                _ = cancel.cancelled() => return Ok(OtaBoxOutcome::Skipped),
                _ = tokio::time::sleep(cfg.enter_ap_delay) => {}
            }
        }

        let ssid = RECEIVER_OTA_SSID.to_string();
        on_phase(OtaBoxPhase::JoiningWifi { ssid: ssid.clone() });
        let mut prompted_manual = false;
        if wifi.join_network(&ssid).await.is_err() {
            prompted_manual = true;
            on_phase(OtaBoxPhase::AwaitingManualWifi { ssid: ssid.clone() });
        }

        let root_url = format!("{}/", cfg.ota_base_url.trim_end_matches('/'));
        let join_started = tokio::time::Instant::now();
        let wait_deadline = join_started + cfg.manual_wifi_timeout;
        loop {
            if cancel.is_cancelled() {
                return Ok(OtaBoxOutcome::Skipped);
            }
            if let Ok(resp) = http.get(&root_url).timeout(Duration::from_secs(2)).send().await {
                if resp.status().is_success() {
                    break;
                }
            }
            let now = tokio::time::Instant::now();
            if !prompted_manual && now.saturating_duration_since(join_started) >= Duration::from_secs(2)
            {
                prompted_manual = true;
                on_phase(OtaBoxPhase::AwaitingManualWifi { ssid: ssid.clone() });
            }
            if now >= wait_deadline {
                return Ok(OtaBoxOutcome::Failed {
                    error: format!("Timed out waiting for Receiver Hub SoftAP '{ssid}' at {root_url}"),
                });
            }
            tokio::select! {
                _ = cancel.cancelled() => return Ok(OtaBoxOutcome::Skipped),
                _ = tokio::time::sleep(cfg.softap_poll_interval) => {}
            }
        }

        on_phase(OtaBoxPhase::Uploading { percent: 0 });
        upload_firmware_to_box(
            &http,
            &cfg.ota_base_url,
            &cfg.firmware_filename,
            &cfg.firmware_bytes,
            |pct| on_phase(OtaBoxPhase::Uploading { percent: pct }),
        )
        .await
        .map_err(|err| OtaBoxOutcome::Failed { error: err })?;

        Ok::<OtaBoxOutcome, OtaBoxOutcome>(OtaBoxOutcome::Updated { fw_version: None })
    }
    .await;

    if let Some(ssid) = &original_ssid {
        let _ = wifi.restore_network(ssid).await;
    }

    match upload_outcome {
        Ok(OtaBoxOutcome::Updated { .. }) => {}
        Ok(other) | Err(other) => return Ok(other),
    }

    on_phase(OtaBoxPhase::VerifyingReboot);
    let verify_deadline = tokio::time::Instant::now() + cfg.reconnect_timeout;
    let check_connected_version = |snap: &quest_driver_protocol::StateSnapshot| -> Option<OtaBoxOutcome> {
        if snap.transport.state != quest_driver_protocol::TransportState::Connected {
            return None;
        }
        if let Some((em, en)) = cfg.expected_version {
            if let Some(ver) = snap.transport.hub_fw_version.as_deref() {
                if parse_fw_major_minor(ver) == Some((em, en)) {
                    return Some(OtaBoxOutcome::Updated {
                        fw_version: Some(ver.to_string()),
                    });
                }
            }
            None
        } else {
            Some(OtaBoxOutcome::Updated {
                fw_version: snap.transport.hub_fw_version.clone(),
            })
        }
    };

    loop {
        let snap_now = engine.snapshot();
        if let Some(done) = check_connected_version(&snap_now) {
            return Ok(done);
        }

        let remaining = verify_deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            if snap_now.transport.state == quest_driver_protocol::TransportState::Connected {
                return Ok(OtaBoxOutcome::Updated {
                    fw_version: snap_now.transport.hub_fw_version,
                });
            }
            return Ok(OtaBoxOutcome::Failed {
                error: "Timed out waiting for Receiver Hub to reconnect after reboot".to_string(),
            });
        }

        tokio::select! {
            _ = cancel.cancelled() => return Ok(OtaBoxOutcome::Skipped),
            _ = tokio::time::sleep(remaining.min(Duration::from_millis(250))) => {}
            _ = events_rx.recv() => {}
        }
    }
}
