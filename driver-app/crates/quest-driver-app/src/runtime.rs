use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use quest_driver_core::config::LastTransportConfig;
use quest_driver_core::ota::{
    run_bulk_ota, run_receiver_ota, validate_firmware_bytes, BulkOtaConfig, ButtonBoxRelease,
    GitHubReleaseClient, OsWifiController, OtaBoxOutcome, OtaBoxPhase, OtaProgressEvent,
    ReceiverOtaConfig, ReleaseCatalog, ReleaseCatalogCheckResult, DEFAULT_GITHUB_API_BASE,
};
use quest_driver_core::transport::{
    list_ble_devices, list_serial_ports, BleDeviceInfo, SerialPortInfo, HEARTBEAT_TIMEOUT,
};
use quest_driver_core::{serve, BoundServer, DriverConfig, DriverEngine};
use quest_driver_protocol::{ClientCommand, DeviceKind, EmulateEventKind, TransportKind};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

const VIRTUAL_LONG_PRESS_MS: u64 = 1000;

#[derive(Debug, Clone, Default)]
pub struct OtaRuntimeState {
    pub latest_release: Option<ButtonBoxRelease>,
    pub latest_receiver_release: Option<ButtonBoxRelease>,
    pub latest_toy_bomb_release: Option<ButtonBoxRelease>,
    pub latest_quest_box_release: Option<ButtonBoxRelease>,
    pub etag: Option<String>,
    pub checking: bool,
    pub check_error: Option<String>,
    pub local_bin: Option<(String, Vec<u8>)>,
    pub local_receiver_bin: Option<(String, Vec<u8>)>,
    pub local_toy_bomb_bin: Option<(String, Vec<u8>)>,
    pub local_quest_box_bin: Option<(String, Vec<u8>)>,
    pub running: bool,
    pub active_box_id: Option<u8>,
    pub phase_by_box: HashMap<u8, OtaBoxPhase>,
    pub result_by_box: HashMap<u8, OtaBoxOutcome>,
    pub receiver_running: bool,
    pub receiver_phase: Option<OtaBoxPhase>,
    pub receiver_outcome: Option<OtaBoxOutcome>,
    pub last_error: Option<String>,
    pub last_cancelled: bool,
    pub cancel_token: Option<CancellationToken>,
}

impl OtaRuntimeState {
    pub fn catalog(&self) -> ReleaseCatalog {
        ReleaseCatalog {
            button_box: self.latest_release.clone(),
            receiver: self.latest_receiver_release.clone(),
            toy_bomb: self.latest_toy_bomb_release.clone(),
            quest_box: self.latest_quest_box_release.clone(),
        }
    }

    pub fn has_firmware_for(&self, kind: DeviceKind) -> bool {
        match kind {
            DeviceKind::ButtonBox => self.local_bin.is_some() || self.latest_release.is_some(),
            DeviceKind::ToyBomb => {
                self.local_toy_bomb_bin.is_some() || self.latest_toy_bomb_release.is_some()
            }
            DeviceKind::QuestBox => {
                self.local_quest_box_bin.is_some() || self.latest_quest_box_release.is_some()
            }
            _ => false,
        }
    }

    pub fn any_device_firmware(&self) -> bool {
        self.has_firmware_for(DeviceKind::ButtonBox)
            || self.has_firmware_for(DeviceKind::ToyBomb)
            || self.has_firmware_for(DeviceKind::QuestBox)
    }
}

/// Bridges the async headless `DriverEngine` / Axum runtime with the synchronous GPUI main thread.
pub struct DriverRuntime {
    pub tokio_rt: tokio::runtime::Runtime,
    pub engine: Arc<DriverEngine>,
    pub config_path: Option<PathBuf>,
    config_cache: Mutex<DriverConfig>,
    bound_server: Mutex<Option<BoundServer>>,
    pub server_error: Mutex<Option<String>>,
    pub gh_client: GitHubReleaseClient,
    pub ota_state: Mutex<OtaRuntimeState>,
    held_boxes: Mutex<HashMap<u8, CancellationToken>>,
    emulate_tx: mpsc::UnboundedSender<ClientCommand>,
}

impl DriverRuntime {
    pub fn start() -> Arc<Self> {
        let tokio_rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .thread_name("quest-driver-tokio")
            .build()
            .expect("failed to start Tokio runtime");

        let config_path = DriverConfig::default_config_path();
        let config = match &config_path {
            Some(path) => {
                let existed = path.exists();
                let mut loaded = DriverConfig::load_from_path(path);
                loaded.normalize();
                if !existed {
                    let _ = loaded.save_to_path(path);
                }
                loaded
            }
            None => DriverConfig::default(),
        };

        let check_startup = config.check_updates_on_startup;
        let startup_reconnect = if config.auto_reconnect {
            config.last_transport.clone()
        } else {
            None
        };
        let port = config.server_port;
        let bind_any = config.lan_enabled || config.phone_lan_enabled;

        let initial_cache = config.clone();
        let engine = DriverEngine::new(config);
        let gh_client = GitHubReleaseClient::new(DEFAULT_GITHUB_API_BASE, None);

        let bind_ip = if bind_any {
            IpAddr::V4(Ipv4Addr::UNSPECIFIED)
        } else {
            IpAddr::V4(Ipv4Addr::LOCALHOST)
        };
        let bind_addr = SocketAddr::new(bind_ip, port);

        let (initial_server, initial_err) = tokio_rt.block_on(async {
            match serve(Arc::clone(&engine), bind_addr).await {
                Ok(bound) => (Some(bound), None),
                Err(err) => (
                    None,
                    Some(format!("Failed to bind {bind_addr}: {err}")),
                ),
            }
        });

        tokio_rt.spawn({
            let engine = Arc::clone(&engine);
            async move {
                let _watchdog = engine.spawn_heartbeat_watchdog(HEARTBEAT_TIMEOUT, Duration::from_secs(1));
                std::future::pending::<()>().await;
            }
        });

        let (emulate_tx, mut emulate_rx) = mpsc::unbounded_channel::<ClientCommand>();
        tokio_rt.spawn({
            let engine = Arc::clone(&engine);
            async move {
                while let Some(cmd) = emulate_rx.recv().await {
                    let _ = engine.execute_operator_command(cmd).await;
                }
            }
        });

        let runtime = Arc::new(Self {
            tokio_rt,
            engine,
            config_path,
            config_cache: Mutex::new(initial_cache),
            bound_server: Mutex::new(initial_server),
            server_error: Mutex::new(initial_err),
            gh_client,
            ota_state: Mutex::new(OtaRuntimeState::default()),
            held_boxes: Mutex::new(HashMap::new()),
            emulate_tx,
        });

        if let Some(last) = startup_reconnect {
            let rt = Arc::clone(&runtime);
            runtime.tokio_rt.spawn(async move {
                match last.kind {
                    TransportKind::Serial => {
                        let _ = rt
                            .engine
                            .connect_serial(&last.target, last.display_name)
                            .await;
                    }
                    TransportKind::Ble => {
                        let _ = rt.engine.connect_ble(&last.target, last.display_name).await;
                    }
                    TransportKind::None | TransportKind::TestMode => {}
                }
            });
        }

        if check_startup {
            runtime.check_github_updates();
        }

        runtime
    }

    pub fn config_snapshot(&self) -> DriverConfig {
        self.config_cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    pub fn update_config_async<F>(self: &Arc<Self>, mutate: F)
    where
        F: Fn(&mut DriverConfig) + Send + Sync + 'static,
    {
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            mutate(&mut cached);
            cached.normalize();
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let snapshot = {
                let mut cfg = rt.engine.config.write().await;
                mutate(&mut cfg);
                cfg.normalize();
                cfg.clone()
            };
            if let Some(path) = &rt.config_path {
                let _ = snapshot.save_to_path(path);
            }
        });
    }

    pub fn save_config_now(self: &Arc<Self>) {
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let cfg = rt.engine.config.read().await.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn set_language(self: &Arc<Self>, lang: &str) {
        let norm = if lang.trim().eq_ignore_ascii_case("ru") {
            "ru"
        } else {
            "en"
        };
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.language = norm.to_string();
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            rt.engine.set_language(norm).await;
            let cfg = rt.engine.config.read().await.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn rename_box(self: &Arc<Self>, box_id: u8, name: Option<String>) {
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.set_box_name(box_id, name.clone());
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let _ = rt.engine.set_box_name(box_id, name).await;
            let cfg = rt.engine.config.read().await.clone();
            *rt.config_cache.lock().unwrap_or_else(|e| e.into_inner()) = cfg.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn forget_all_devices(self: &Arc<Self>) {
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.box_names.clear();
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let _ = rt.engine.execute_operator_command(ClientCommand::ResetAll).await;
            rt.engine.clear_all_box_names().await;
            let cfg = rt.engine.config.read().await.clone();
            *rt.config_cache.lock().unwrap_or_else(|e| e.into_inner()) = cfg.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn restart_server(self: &Arc<Self>) {
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let old = {
                let mut guard = rt.bound_server.lock().unwrap_or_else(|e| e.into_inner());
                guard.take()
            };
            if let Some(bound) = old {
                bound.shutdown.cancel();
                let _ = bound.task.await;
            }

            let cfg = rt.engine.config.read().await.clone();
            let ip = if cfg.lan_enabled || cfg.phone_lan_enabled {
                IpAddr::V4(Ipv4Addr::UNSPECIFIED)
            } else {
                IpAddr::V4(Ipv4Addr::LOCALHOST)
            };
            let addr = SocketAddr::new(ip, cfg.server_port);
            match serve(Arc::clone(&rt.engine), addr).await {
                Ok(bound) => {
                    *rt.bound_server.lock().unwrap_or_else(|e| e.into_inner()) = Some(bound);
                    *rt.server_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
                }
                Err(err) => {
                    *rt.server_error.lock().unwrap_or_else(|e| e.into_inner()) =
                        Some(format!("Failed to bind {addr}: {err}"));
                }
            }
        });
    }

    pub fn send_operator_command(self: &Arc<Self>, cmd: ClientCommand) {
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.spawn(async move {
            let _ = engine.execute_operator_command(cmd).await;
        });
    }

    pub fn spawn_virtual_prop(self: &Arc<Self>, kind: DeviceKind) {
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.spawn(async move {
            let _ = engine.spawn_virtual_prop(kind).await;
        });
    }

    /// Starts holding a virtual/hardware button dome: immediately queues `Pressed`,
    /// then emits `LongPress` after `VIRTUAL_LONG_PRESS_MS` (`1000 ms`) if still held.
    pub fn begin_virtual_press(self: &Arc<Self>, box_id: u8) {
        let token = CancellationToken::new();
        {
            let mut held = self.held_boxes.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(prev) = held.insert(box_id, token.clone()) {
                prev.cancel();
            }
        }

        let _ = self.emulate_tx.send(ClientCommand::EmulateEvent {
            box_id,
            event: EmulateEventKind::Pressed,
        });

        let tx = self.emulate_tx.clone();
        self.tokio_rt.spawn(async move {
            tokio::select! {
                _ = token.cancelled() => {}
                _ = tokio::time::sleep(Duration::from_millis(VIRTUAL_LONG_PRESS_MS)) => {
                    if !token.is_cancelled() {
                        let _ = tx.send(ClientCommand::EmulateEvent {
                            box_id,
                            event: EmulateEventKind::LongPress,
                        });
                    }
                }
            }
        });
    }

    /// Ends an active dome hold and queues `Released` (no-op if not currently held).
    pub fn end_virtual_press(self: &Arc<Self>, box_id: u8) {
        let prev = {
            let mut held = self.held_boxes.lock().unwrap_or_else(|e| e.into_inner());
            held.remove(&box_id)
        };
        let Some(token) = prev else {
            return;
        };
        token.cancel();

        let _ = self.emulate_tx.send(ClientCommand::EmulateEvent {
            box_id,
            event: EmulateEventKind::Released,
        });
    }

    /// Emulates a complete physical `1s` hold sequence (`Pressed` -> `1000 ms` `LongPress` -> `Released`).
    pub fn trigger_virtual_long_press(self: &Arc<Self>, box_id: u8) {
        self.begin_virtual_press(box_id);
        let token_opt = self
            .held_boxes
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&box_id)
            .cloned();
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            if let Some(tok) = token_opt {
                tokio::select! {
                    _ = tok.cancelled() => return,
                    _ = tokio::time::sleep(Duration::from_millis(VIRTUAL_LONG_PRESS_MS + 150)) => {}
                }
            } else {
                tokio::time::sleep(Duration::from_millis(VIRTUAL_LONG_PRESS_MS + 150)).await;
            }
            rt.end_virtual_press(box_id);
        });
    }

    /// Clears transient per-run OTA errors and outcome pills when idle.
    pub fn clear_stale_ota_outcomes(&self) {
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        if !st.running && !st.receiver_running {
            st.result_by_box.clear();
            st.receiver_outcome = None;
            st.last_error = None;
            st.last_cancelled = false;
        }
    }

    /// Cancels all active virtual dome hold timers across transport/mode transitions.
    fn clear_held_virtual_presses(&self) {
        let mut held = self.held_boxes.lock().unwrap_or_else(|e| e.into_inner());
        for (_, token) in held.drain() {
            token.cancel();
        }
    }

    pub fn set_test_mode(self: &Arc<Self>, enabled: bool, box_count: Option<u8>) {
        self.clear_held_virtual_presses();
        self.clear_stale_ota_outcomes();
        if let Some(count) = box_count {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.test_mode_box_count = count;
            cached.normalize();
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            rt.engine.set_test_mode(enabled, box_count).await;
            let cfg = rt.engine.config.read().await.clone();
            *rt.config_cache.lock().unwrap_or_else(|e| e.into_inner()) = cfg.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn connect_serial(self: &Arc<Self>, port_name: String, display_name: Option<String>) {
        self.clear_held_virtual_presses();
        self.clear_stale_ota_outcomes();
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.last_transport = Some(LastTransportConfig {
                kind: TransportKind::Serial,
                target: port_name.clone(),
                display_name: display_name.clone(),
            });
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let _ = rt.engine.connect_serial(&port_name, display_name).await;
            let cfg = rt.engine.config.read().await.clone();
            *rt.config_cache.lock().unwrap_or_else(|e| e.into_inner()) = cfg.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn connect_ble(self: &Arc<Self>, device_id: String, display_name: Option<String>) {
        self.clear_held_virtual_presses();
        self.clear_stale_ota_outcomes();
        {
            let mut cached = self.config_cache.lock().unwrap_or_else(|e| e.into_inner());
            cached.last_transport = Some(LastTransportConfig {
                kind: TransportKind::Ble,
                target: device_id.clone(),
                display_name: display_name.clone(),
            });
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let _ = rt.engine.connect_ble(&device_id, display_name).await;
            let cfg = rt.engine.config.read().await.clone();
            *rt.config_cache.lock().unwrap_or_else(|e| e.into_inner()) = cfg.clone();
            if let Some(path) = &rt.config_path {
                let _ = cfg.save_to_path(path);
            }
        });
    }

    pub fn disconnect_transport(self: &Arc<Self>) {
        self.clear_held_virtual_presses();
        self.clear_stale_ota_outcomes();
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.spawn(async move {
            engine.disconnect().await;
        });
    }

    pub fn set_phone_lan_enabled(self: &Arc<Self>, enabled: bool) {
        self.update_config_async(move |c| c.phone_lan_enabled = enabled);
        if !enabled {
            self.engine.disconnect_all_lan_phones();
        }
        self.restart_server();
    }

    pub fn kick_phone(&self, box_id: u8) {
        self.engine.kick_phone(box_id);
    }

    pub fn start_receiver_phone_ap(self: &Arc<Self>) {
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.spawn(async move {
            let _ = engine.start_receiver_phone_ap().await;
        });
    }

    pub fn stop_receiver_phone_ap(self: &Arc<Self>) {
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.spawn(async move {
            let _ = engine.stop_receiver_phone_ap().await;
        });
    }

    pub fn list_serial_ports_sync(&self, show_all_windows: bool) -> Vec<SerialPortInfo> {
        list_serial_ports(show_all_windows)
    }

    pub fn scan_ble_async<F>(self: &Arc<Self>, on_done: F)
    where
        F: FnOnce(Result<Vec<BleDeviceInfo>, String>) + Send + 'static,
    {
        self.tokio_rt.spawn(async move {
            let res = list_ble_devices().await;
            on_done(res);
        });
    }

    pub fn check_github_updates(self: &Arc<Self>) {
        {
            let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            if st.checking {
                return;
            }
            st.checking = true;
            st.check_error = None;
        }
        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let etag = {
                rt.ota_state
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .etag
                    .clone()
            };
            let res = rt
                .gh_client
                .check_latest_releases(etag.as_deref())
                .await;
            let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            st.checking = false;
            match res {
                Ok(ReleaseCatalogCheckResult::NotModified) => {}
                Ok(ReleaseCatalogCheckResult::Found { catalog, etag }) => {
                    let cat = *catalog;
                    st.latest_release = cat.button_box;
                    st.latest_receiver_release = cat.receiver;
                    st.latest_toy_bomb_release = cat.toy_bomb;
                    st.latest_quest_box_release = cat.quest_box;
                    if !st.running && !st.receiver_running {
                        st.receiver_outcome = None;
                        st.result_by_box.clear();
                    }
                    if etag.is_some() {
                        st.etag = etag;
                    }
                    st.check_error = None;
                }
                Err(err) => {
                    st.check_error = Some(err.to_string());
                }
            }
        });
    }

    pub fn load_local_firmware(&self, path: PathBuf) -> Result<String, String> {
        let bytes = std::fs::read(&path).map_err(|e| format!("Failed to read file: {e}"))?;
        validate_firmware_bytes(&bytes, None).map_err(|e| e.to_string())?;
        let name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("firmware.bin")
            .to_string();
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        st.local_bin = Some((name.clone(), bytes));
        st.last_error = None;
        Ok(name)
    }

    pub fn clear_local_firmware(&self) {
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        st.local_bin = None;
    }

    pub fn load_local_receiver_firmware(&self, path: PathBuf) -> Result<String, String> {
        let bytes = std::fs::read(&path).map_err(|e| format!("Failed to read file: {e}"))?;
        validate_firmware_bytes(&bytes, None).map_err(|e| e.to_string())?;
        let name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("firmware-receiver.bin")
            .to_string();
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        st.local_receiver_bin = Some((name.clone(), bytes));
        st.last_error = None;
        Ok(name)
    }

    pub fn clear_local_receiver_firmware(&self) {
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        st.local_receiver_bin = None;
    }

    pub fn load_local_prop_firmware(
        &self,
        kind: DeviceKind,
        path: PathBuf,
    ) -> Result<String, String> {
        let bytes = std::fs::read(&path).map_err(|e| format!("Failed to read file: {e}"))?;
        validate_firmware_bytes(&bytes, None).map_err(|e| e.to_string())?;
        let name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("firmware.bin")
            .to_string();
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        match kind {
            DeviceKind::ButtonBox => st.local_bin = Some((name.clone(), bytes)),
            DeviceKind::ToyBomb => st.local_toy_bomb_bin = Some((name.clone(), bytes)),
            DeviceKind::QuestBox => st.local_quest_box_bin = Some((name.clone(), bytes)),
            _ => return Err(format!("Unsupported device kind: {:?}", kind)),
        }
        st.last_error = None;
        Ok(name)
    }

    pub fn clear_local_prop_firmware(&self, kind: DeviceKind) {
        let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        match kind {
            DeviceKind::ButtonBox => st.local_bin = None,
            DeviceKind::ToyBomb => st.local_toy_bomb_bin = None,
            DeviceKind::QuestBox => st.local_quest_box_bin = None,
            _ => {}
        }
    }

    pub fn start_receiver_ota(
        self: &Arc<Self>,
        force_release_controller: bool,
    ) -> Result<(), String> {
        let (local_bin, latest_release) = {
            let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            if st.running || st.receiver_running {
                return Err("A firmware update is already running".to_string());
            }
            let pair = (
                st.local_receiver_bin.clone(),
                st.latest_receiver_release.clone(),
            );
            if pair.0.is_none() && pair.1.is_none() {
                return Err("No Receiver Hub firmware binary selected or release available".to_string());
            }
            st.receiver_running = true;
            st.receiver_phase = None;
            st.receiver_outcome = None;
            st.last_error = None;
            st.last_cancelled = false;
            pair
        };

        let cancel = CancellationToken::new();
        {
            let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            st.cancel_token = Some(cancel.clone());
        }

        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let binary_res = if let Some((name, bytes)) = local_bin {
                    Ok((name, bytes, None))
                } else if let Some(rel) = latest_release {
                    match rt.gh_client.download_release_binary(&rel).await {
                        Ok((_, bytes)) => Ok((rel.asset_name, bytes, Some((rel.major, rel.minor)))),
                        Err(e) => Err(e.to_string()),
                    }
                } else {
                    Err("No Receiver Hub firmware image available".to_string())
                };

            let (filename, bytes, expected_version) = match binary_res {
                Ok(v) => v,
                Err(err) => {
                    let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
                    st.receiver_running = false;
                    st.cancel_token = None;
                    st.last_error = Some(err);
                    return;
                }
            };

            let mut cfg = ReceiverOtaConfig::new(filename, bytes);
            cfg.expected_version = expected_version;
            cfg.force_release_controller = force_release_controller;

            let wifi = OsWifiController;
            let ota_res = run_receiver_ota(
                Arc::clone(&rt.engine),
                &wifi,
                cfg,
                cancel.clone(),
                |phase| {
                    let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
                    st.receiver_phase = Some(phase);
                },
            )
            .await;

            let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            st.receiver_running = false;
            st.receiver_phase = None;
            st.cancel_token = None;
            st.last_cancelled = cancel.is_cancelled();
            match ota_res {
                Ok(outcome) => {
                    if let OtaBoxOutcome::Failed { error } = &outcome {
                        st.last_error = Some(error.clone());
                    }
                    st.receiver_outcome = Some(outcome);
                }
                Err(err) => {
                    st.last_error = Some(err.to_string());
                }
            }
        });

        Ok(())
    }

    pub fn start_bulk_ota(
        self: &Arc<Self>,
        box_ids: Vec<u8>,
        force_release_controller: bool,
    ) -> Result<(), String> {
        let snap = self.engine.snapshot();
        let mut device_kinds = HashMap::new();
        let mut needed_kinds = std::collections::HashSet::new();
        for &id in &box_ids {
            let kind = snap
                .devices
                .iter()
                .find(|d| d.box_id == id)
                .map(|d| d.kind)
                .unwrap_or(DeviceKind::ButtonBox);
            device_kinds.insert(id, kind);
            needed_kinds.insert(kind);
        }

        let (local_by_kind, rel_by_kind) = {
            let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            if st.running || st.receiver_running {
                return Err("A firmware update is already running".to_string());
            }
            if box_ids.is_empty() {
                return Err("Select at least one paired device to update".to_string());
            }
            for &kind in &needed_kinds {
                if !st.has_firmware_for(kind) {
                    return Err(format!(
                        "No firmware binary selected or release available for {}",
                        kind.display_label()
                    ));
                }
            }
            let locals = HashMap::from([
                (DeviceKind::ButtonBox, st.local_bin.clone()),
                (DeviceKind::ToyBomb, st.local_toy_bomb_bin.clone()),
                (DeviceKind::QuestBox, st.local_quest_box_bin.clone()),
            ]);
            let rels = HashMap::from([
                (DeviceKind::ButtonBox, st.latest_release.clone()),
                (DeviceKind::ToyBomb, st.latest_toy_bomb_release.clone()),
                (DeviceKind::QuestBox, st.latest_quest_box_release.clone()),
            ]);
            st.running = true;
            st.active_box_id = None;
            st.phase_by_box.clear();
            st.result_by_box.clear();
            st.last_error = None;
            st.last_cancelled = false;
            (locals, rels)
        };

        let cancel = CancellationToken::new();
        {
            let mut st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            st.cancel_token = Some(cancel.clone());
        }

        let rt = Arc::clone(self);
        self.tokio_rt.spawn(async move {
            let mut firmware_by_kind: HashMap<DeviceKind, (String, Vec<u8>)> = HashMap::new();
            let mut target_version_by_kind: HashMap<DeviceKind, String> = HashMap::new();

            for kind in needed_kinds {
                if let Some(Some((name, bytes))) = local_by_kind.get(&kind) {
                    firmware_by_kind.insert(kind, (name.clone(), bytes.clone()));
                } else if let Some(Some(rel)) = rel_by_kind.get(&kind) {
                    match rt.gh_client.download_release_binary(rel).await {
                        Ok((_, bytes)) => {
                            firmware_by_kind.insert(kind, (rel.asset_name.clone(), bytes));
                            target_version_by_kind.insert(kind, rel.version.clone());
                        }
                        Err(e) => {
                            let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
                            st.running = false;
                            st.cancel_token = None;
                            st.last_error = Some(format!(
                                "{} firmware download failed: {e}",
                                kind.display_label()
                            ));
                            return;
                        }
                    }
                } else {
                    let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
                    st.running = false;
                    st.cancel_token = None;
                    st.last_error = Some(format!(
                        "No firmware image available for {}",
                        kind.display_label()
                    ));
                    return;
                }
            }

            let (fallback_name, fallback_bytes) = firmware_by_kind
                .get(&DeviceKind::ButtonBox)
                .cloned()
                .unwrap_or_else(|| (String::new(), Vec::new()));
            let mut cfg = BulkOtaConfig::new(box_ids, fallback_name, fallback_bytes);
            cfg.target_version = target_version_by_kind.get(&DeviceKind::ButtonBox).cloned();
            cfg.device_kinds = device_kinds;
            cfg.firmware_by_kind = firmware_by_kind;
            cfg.target_version_by_kind = target_version_by_kind;
            cfg.force_release_controller = force_release_controller;

            let (tx, mut rx) = mpsc::channel::<OtaProgressEvent>(64);
            let rt_events = Arc::clone(&rt);
            let progress_task = tokio::spawn(async move {
                while let Some(ev) = rx.recv().await {
                    let mut st = rt_events.ota_state.lock().unwrap_or_else(|e| e.into_inner());
                    match ev {
                        OtaProgressEvent::Started { .. } => {}
                        OtaProgressEvent::BoxPhase { box_id, phase } => {
                            st.active_box_id = Some(box_id);
                            st.phase_by_box.insert(box_id, phase);
                        }
                        OtaProgressEvent::BoxFinished { result } => {
                            st.phase_by_box.remove(&result.box_id);
                            st.result_by_box.insert(result.box_id, result.outcome);
                        }
                        OtaProgressEvent::Completed { cancelled, .. } => {
                            st.last_cancelled = cancelled;
                        }
                    }
                }
            });

            let wifi = OsWifiController;
            let ota_res = run_bulk_ota(
                Arc::clone(&rt.engine),
                &wifi,
                cfg,
                cancel,
                Some(tx),
            )
            .await;

            let _ = progress_task.await;
            let mut st = rt.ota_state.lock().unwrap_or_else(|e| e.into_inner());
            st.running = false;
            st.active_box_id = None;
            st.cancel_token = None;
            if let Err(err) = ota_res {
                st.last_error = Some(err.to_string());
            }
        });

        Ok(())
    }

    pub fn cancel_ota(&self) {
        let st = self.ota_state.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(tok) = &st.cancel_token {
            tok.cancel();
        }
    }

    pub fn graceful_shutdown(&self) {
        self.cancel_ota();
        let bound = {
            let mut guard = self.bound_server.lock().unwrap_or_else(|e| e.into_inner());
            guard.take()
        };
        let engine = Arc::clone(&self.engine);
        self.tokio_rt.block_on(async {
            let _ = tokio::time::timeout(Duration::from_secs(2), async {
                let _ = engine.restore_standby().await;
                engine.disconnect().await;
                if let Some(srv) = bound {
                    srv.shutdown.cancel();
                    let _ = srv.task.await;
                }
            })
            .await;
        });
    }
}
