use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use quest_driver_protocol::{
    AckData, BombWireKind, ClientCommand, ClientMessage, ControlChangeReason, ControllerInfo,
    DeviceKind, DeviceSource, EmulateEventKind, ErrorCode, HealthResponse, HubRadioInfo,
    PhoneApStatus, ServerMessage, StateSnapshot, TransportKind, TransportState, TransportStatus,
    PROTOCOL_VERSION,
};
use tokio::sync::{broadcast, mpsc, RwLock};
use tokio::task::JoinHandle;
use uuid::Uuid;

use crate::codec::{encode_hub_command, validate_box_id, HubLine};
use crate::config::{sanitize_box_name, DriverConfig, LastTransportConfig};
use crate::lease::{ClaimOutcome, LeaseManager};
use crate::phone_remote::{PhoneManager, PhoneServerMsg};
use crate::registry::DeviceRegistry;
use crate::simulator::VirtualHubSimulator;
use crate::transport::{reconnect_backoff, ActiveTransportHandle, BleSession, SerialSession};

const MAX_CONSOLE_ENTRIES: usize = 500;
const CLIENT_CHANNEL_CAPACITY: usize = 256;
const EVENT_BROADCAST_CAPACITY: usize = 256;
const LOCKED_ATTEMPT_LOOKAHEAD_MS: u64 = 15;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConsoleCategory {
    Tx,
    Rx,
    System,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConnectedClientInfo {
    pub client_id: String,
    pub client_name: String,
    pub is_controller: bool,
}

#[derive(Debug, Clone)]
pub struct ConsoleEntry {
    pub ts_ms: u64,
    pub category: ConsoleCategory,
    pub text: String,
}

#[derive(Debug)]
struct ClientRecord {
    client_name: String,
    subscribe_raw: bool,
    tx: mpsc::Sender<ServerMessage>,
}

#[derive(Debug)]
struct EngineState {
    transport_status: TransportStatus,
    registry: DeviceRegistry,
    box_names: BTreeMap<u8, String>,
    phone_manager: PhoneManager,
    phone_ap_status: PhoneApStatus,
    simulator: Option<VirtualHubSimulator>,
    lease: LeaseManager,
    clients: HashMap<String, ClientRecord>,
    console: VecDeque<ConsoleEntry>,
    hardware_tx: Option<mpsc::Sender<String>>,
    last_rx_at: Option<Instant>,
    auto_reconnect_paused: bool,
    event_tx: broadcast::Sender<ServerMessage>,
}

impl Default for EngineState {
    fn default() -> Self {
        let (event_tx, _) = broadcast::channel(EVENT_BROADCAST_CAPACITY);
        Self {
            transport_status: TransportStatus::default(),
            registry: DeviceRegistry::default(),
            box_names: BTreeMap::new(),
            phone_manager: PhoneManager::default(),
            phone_ap_status: PhoneApStatus::default(),
            simulator: None,
            lease: LeaseManager::default(),
            clients: HashMap::new(),
            console: VecDeque::with_capacity(MAX_CONSOLE_ENTRIES),
            hardware_tx: None,
            last_rx_at: None,
            auto_reconnect_paused: false,
            event_tx,
        }
    }
}

/// Central headless engine managing state, transports, Virtual Test Mode,
/// Active Controller leases, hardware command routing, and WebSocket fanout.
pub struct DriverEngine {
    pub config: RwLock<DriverConfig>,
    transport_op: tokio::sync::Mutex<()>,
    active_transport: tokio::sync::Mutex<ActiveTransportHandle>,
    reconnect_task: tokio::sync::Mutex<Option<JoinHandle<()>>>,
    sim_tick_task: tokio::sync::Mutex<Option<JoinHandle<()>>>,
    state: Mutex<EngineState>,
    driver_version: String,
    bound_port: Mutex<u16>,
}

impl std::fmt::Debug for DriverEngine {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DriverEngine")
            .field("driver_version", &self.driver_version)
            .finish()
    }
}

impl DriverEngine {
    pub fn new(mut config: DriverConfig) -> Arc<Self> {
        config.normalize();
        let port = config.server_port;
        let initial_names = config.box_names.clone();
        let initial_lang = config.language.clone();
        let mut init_state = EngineState {
            box_names: initial_names,
            ..Default::default()
        };
        init_state.phone_manager.set_language(&initial_lang);
        Arc::new(Self {
            config: RwLock::new(config),
            transport_op: tokio::sync::Mutex::new(()),
            active_transport: tokio::sync::Mutex::new(ActiveTransportHandle::None),
            reconnect_task: tokio::sync::Mutex::new(None),
            sim_tick_task: tokio::sync::Mutex::new(None),
            state: Mutex::new(init_state),
            driver_version: env!("CARGO_PKG_VERSION").to_string(),
            bound_port: Mutex::new(port),
        })
    }

    /// Subscribes to typed `ServerMessage` events (used by OTA verification & GPUI views).
    pub fn subscribe_events(&self) -> broadcast::Receiver<ServerMessage> {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.event_tx.subscribe()
    }

    pub fn set_bound_port(&self, port: u16) {
        let mut guard = self.bound_port.lock().unwrap_or_else(|e| e.into_inner());
        *guard = port;
    }

    pub fn bound_port(&self) -> u16 {
        *self.bound_port.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn now_ms() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0)
    }

    pub fn new_client_id() -> String {
        let raw = Uuid::new_v4().simple().to_string();
        format!("client-{}", &raw[..6])
    }

    pub async fn health(&self, is_loopback: bool) -> HealthResponse {
        let cfg = self.config.read().await;
        let auth_required = cfg.lan_enabled && !is_loopback;
        drop(cfg);

        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let transport_connected = Self::is_writable_locked(&st);
        HealthResponse {
            ok: true,
            protocol_version: PROTOCOL_VERSION,
            driver_version: self.driver_version.clone(),
            transport_connected,
            transport_kind: st.transport_status.kind,
            test_mode: st.simulator.is_some(),
            auth_required,
        }
    }

    fn is_writable_locked(st: &EngineState) -> bool {
        matches!(
            st.transport_status.state,
            TransportState::Connected | TransportState::TestMode
        ) || st.phone_manager.has_any_slot()
    }

    pub fn phone_ap_status(&self) -> PhoneApStatus {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.phone_ap_status.clone()
    }

    pub fn connected_lan_phone_count(&self) -> usize {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.phone_manager.slot_ids().len()
    }

    pub fn snapshot(&self) -> StateSnapshot {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        Self::snapshot_locked(&self.driver_version, &st)
    }

    fn stamp_device_name(box_names: &BTreeMap<u8, String>, dev: &mut quest_driver_protocol::DeviceState) {
        dev.name = box_names.get(&dev.box_id).cloned();
    }

    fn stamp_server_message(box_names: &BTreeMap<u8, String>, msg: &mut ServerMessage) {
        match msg {
            ServerMessage::StateSnapshot { state, .. } => {
                for dev in &mut state.devices {
                    Self::stamp_device_name(box_names, dev);
                }
            }
            ServerMessage::DeviceConnected { device, .. }
            | ServerMessage::DeviceUpdated { device, .. } => {
                Self::stamp_device_name(box_names, device);
            }
            _ => {}
        }
    }

    fn snapshot_locked(driver_version: &str, st: &EngineState) -> StateSnapshot {
        let mut devices = st.registry.snapshot_devices();
        for dev in &mut devices {
            Self::stamp_device_name(&st.box_names, dev);
        }
        StateSnapshot {
            protocol_version: PROTOCOL_VERSION,
            driver_version: driver_version.to_string(),
            transport: st.transport_status.clone(),
            controller: st.lease.current().cloned(),
            test_mode: st.simulator.is_some(),
            paused: st.registry.paused,
            probing_box_id: st.registry.probing_box_id,
            devices,
        }
    }

    /// Sets or clears a persisted custom display name for a button box (`1..=10`),
    /// immediately updating `snapshot()` and broadcasting `device_updated` if active.
    pub async fn set_box_name(
        &self,
        box_id: u8,
        name: Option<String>,
    ) -> Result<Option<String>, String> {
        if !(1..=quest_driver_protocol::MAX_DEVICES).contains(&box_id) {
            return Err(format!("Box ID {box_id} is out of range (1..=10)"));
        }
        let clean = sanitize_box_name(name.as_deref());
        {
            let mut cfg = self.config.write().await;
            cfg.set_box_name(box_id, clean.clone());
        }

        let ts_ms = Self::now_ms();
        let hub_set_name_tx: Option<(mpsc::Sender<String>, String)> = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let mut pending = None;
            match &clean {
                Some(val) => {
                    st.box_names.insert(box_id, val.clone());
                }
                None => {
                    st.box_names.remove(&box_id);
                }
            }
            if st.phone_manager.contains(box_id) {
                st.phone_manager.push_name_update(box_id, clean.as_deref());
            } else if st
                .registry
                .get(box_id)
                .is_some_and(|d| d.source == DeviceSource::PhoneHub)
            {
                if let Some(tx) = st.hardware_tx.clone() {
                    let sanitized: String = clean
                        .as_deref()
                        .unwrap_or("")
                        .chars()
                        .filter(|c| !c.is_control() && *c != ':')
                        .collect();
                    pending = Some((tx, format!("SET_NAME:{box_id}:{sanitized}")));
                }
            }
            if let Some(updated_dev) = st.registry.set_device_name(box_id, clean.clone()) {
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::DeviceUpdated {
                        ts_ms,
                        device: updated_dev,
                    },
                );
            }
            Self::push_console(
                &mut st,
                ConsoleCategory::System,
                match &clean {
                    Some(val) => format!("Renamed Box {box_id} to '{val}'"),
                    None => format!("Reset Box {box_id} name"),
                },
                ts_ms,
            );
            pending
        };
        if let Some((tx, line)) = hub_set_name_tx {
            let _ = tx.send(line).await;
        }
        Ok(clean)
    }

    /// Clears all persisted custom button box names across config, engine state, and registry.
    pub async fn clear_all_box_names(&self) {
        {
            let mut cfg = self.config.write().await;
            cfg.box_names.clear();
        }
        let ts_ms = Self::now_ms();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.box_names.clear();
        st.registry.clear_all_device_names();
        Self::push_console(
            &mut st,
            ConsoleCategory::System,
            "Cleared all custom box names".to_string(),
            ts_ms,
        );
    }

    pub fn console_entries(&self) -> Vec<ConsoleEntry> {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.console.iter().cloned().collect()
    }

    pub fn clear_console(&self) {
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.console.clear();
    }

    pub fn connected_clients(&self) -> Vec<ConnectedClientInfo> {
        let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let ctrl_id = st.lease.current().map(|c| c.client_id.as_str());
        let mut list: Vec<ConnectedClientInfo> = st
            .clients
            .iter()
            .map(|(id, rec)| ConnectedClientInfo {
                client_id: id.clone(),
                client_name: rec.client_name.clone(),
                is_controller: ctrl_id == Some(id.as_str()),
            })
            .collect();
        list.sort_by(|a, b| a.client_id.cmp(&b.client_id));
        list
    }

    /// Promotes a connected WebSocket client to Active Controller from the operator UI.
    pub async fn promote_controller(
        &self,
        target_client_id: &str,
    ) -> Result<ControllerInfo, String> {
        let ts_ms = Self::now_ms();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let client_name = st
            .clients
            .get(target_client_id)
            .map(|c| c.client_name.clone())
            .ok_or_else(|| format!("Client '{target_client_id}' is not connected"))?;

        match st.lease.claim(target_client_id, &client_name, true, ts_ms) {
            Ok(ClaimOutcome::AlreadyHeld(info)) => Ok(info),
            Ok(ClaimOutcome::Claimed(info)) => {
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::ControlChanged {
                        ts_ms,
                        controller: Some(info.clone()),
                        reason: ControlChangeReason::Forced,
                    },
                );
                Self::push_console(
                    &mut st,
                    ConsoleCategory::System,
                    format!("Promoted Active Controller to '{}'", info.client_name),
                    ts_ms,
                );
                Ok(info)
            }
            Ok(ClaimOutcome::TakenOver { previous, current }) => {
                if let Some(prev_client) = st.clients.get(&previous.client_id) {
                    let _ = prev_client.tx.try_send(ServerMessage::ControlRevoked {
                        ts_ms,
                        new_controller: current.clone(),
                    });
                }
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::ControlChanged {
                        ts_ms,
                        controller: Some(current.clone()),
                        reason: ControlChangeReason::Forced,
                    },
                );
                Self::push_console(
                    &mut st,
                    ConsoleCategory::System,
                    format!("Promoted Active Controller to '{}'", current.client_name),
                    ts_ms,
                );
                Ok(current)
            }
            Err((_, message)) => Err(message),
        }
    }

    fn push_console(st: &mut EngineState, category: ConsoleCategory, text: String, ts_ms: u64) {
        if st.console.len() >= MAX_CONSOLE_ENTRIES {
            st.console.pop_front();
        }
        st.console.push_back(ConsoleEntry {
            ts_ms,
            category,
            text,
        });
    }

    fn broadcast_raw_locked(st: &EngineState, line: &str, ts_ms: u64) {
        let msg = ServerMessage::RawRx {
            ts_ms,
            line: line.to_string(),
        };
        Self::broadcast_locked(st, &msg);
    }

    fn broadcast_locked(st: &EngineState, msg: &ServerMessage) {
        let mut stamped = msg.clone();
        Self::stamp_server_message(&st.box_names, &mut stamped);
        let _ = st.event_tx.send(stamped.clone());
        for client in st.clients.values() {
            if matches!(stamped, ServerMessage::RawRx { .. }) && !client.subscribe_raw {
                continue;
            }
            let _ = client.tx.try_send(stamped.clone());
        }
    }

    /// Registers an authenticated WebSocket client and returns its outbound receiver.
    pub fn register_client(
        &self,
        client_id: String,
        client_name: String,
        subscribe_raw: bool,
    ) -> mpsc::Receiver<ServerMessage> {
        let (tx, rx) = mpsc::channel(CLIENT_CHANNEL_CAPACITY);
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.clients.insert(
            client_id,
            ClientRecord {
                client_name,
                subscribe_raw,
                tx,
            },
        );
        rx
    }

    async fn cancel_reconnect_task(&self) {
        let handle = {
            let mut guard = self.reconnect_task.lock().await;
            guard.take()
        };
        if let Some(h) = handle {
            h.abort();
        }
    }

    async fn teardown_active_transport(&self) {
        let prev = {
            let mut guard = self.active_transport.lock().await;
            std::mem::take(&mut *guard)
        };
        prev.teardown().await;
    }

    /// Enables or disables Virtual Test Mode (`1..=20` simulated boxes).
    pub async fn set_test_mode(self: &Arc<Self>, enabled: bool, box_count: Option<u8>) {
        let _op_guard = self.transport_op.lock().await;
        self.cancel_reconnect_task().await;
        self.cancel_sim_tick_task().await;
        self.teardown_active_transport().await;

        let count = {
            let mut cfg = self.config.write().await;
            if let Some(c) = box_count {
                cfg.test_mode_box_count = c.clamp(1, quest_driver_protocol::MAX_DEVICES);
            }
            cfg.test_mode_box_count
        };

        let ts_ms = Self::now_ms();
        let now = Instant::now();

        let (init_lines, snapshot, transport_changed) = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.hardware_tx = None;
            st.last_rx_at = None;
            st.auto_reconnect_paused = true;
            st.phone_ap_status = PhoneApStatus::default();
            st.registry.clear_non_lan_phones();

            if enabled {
                let (sim, lines) = VirtualHubSimulator::new(count);
                st.simulator = Some(sim);
                st.transport_status = TransportStatus {
                    state: TransportState::TestMode,
                    kind: TransportKind::TestMode,
                    target: Some(format!("virtual-{count}")),
                    display_name: Some(format!("Virtual Hub ({count} boxes)")),
                    reconnect_attempt: 0,
                    last_rx_ms: Some(ts_ms),
                    error: None,
                    hub_fw_version: Some("3.0".to_string()),
                    hub_radio: Some(HubRadioInfo {
                        channel: 6,
                        mac: "02:00:00:00:00:01".to_string(),
                        pairing_open: true,
                    }),
                };
                Self::push_console(
                    &mut st,
                    ConsoleCategory::System,
                    format!("Virtual Test Mode enabled ({count} boxes)"),
                    ts_ms,
                );
                let sim_ids: std::collections::BTreeSet<u8> = (1..=count).collect();
                Self::evict_phone_collisions_locked(&mut st, &sim_ids, ts_ms, now);
                for l in &lines {
                    let events = st.registry.apply_hub_line(l, ts_ms, now);
                    for ev in &events {
                        Self::broadcast_locked(&st, ev);
                    }
                }
                for id in 1..=count {
                    st.registry.set_device_source(id, DeviceSource::Virtual);
                }
                let tc = ServerMessage::TransportChanged {
                    ts_ms,
                    transport: st.transport_status.clone(),
                };
                let snap = Self::snapshot_locked(&self.driver_version, &st);
                Self::broadcast_locked(&st, &tc);
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::StateSnapshot {
                        ts_ms,
                        state: snap.clone(),
                    },
                );
                (lines, snap, tc)
            } else {
                st.simulator = None;
                st.transport_status = TransportStatus {
                    state: TransportState::Disconnected,
                    kind: TransportKind::None,
                    target: None,
                    display_name: None,
                    reconnect_attempt: 0,
                    last_rx_ms: None,
                    error: None,
                    hub_fw_version: None,
                    hub_radio: None,
                };
                Self::push_console(
                    &mut st,
                    ConsoleCategory::System,
                    "Virtual Test Mode disabled".to_string(),
                    ts_ms,
                );
                let tc = ServerMessage::TransportChanged {
                    ts_ms,
                    transport: st.transport_status.clone(),
                };
                let snap = Self::snapshot_locked(&self.driver_version, &st);
                Self::broadcast_locked(&st, &tc);
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::StateSnapshot {
                        ts_ms,
                        state: snap.clone(),
                    },
                );
                (Vec::new(), snap, tc)
            }
        };

        if enabled {
            self.spawn_sim_tick_task().await;
        }
        let _ = (init_lines, snapshot, transport_changed);
    }

    async fn cancel_sim_tick_task(&self) {
        if let Some(handle) = self.sim_tick_task.lock().await.take() {
            handle.abort();
        }
    }

    async fn spawn_sim_tick_task(self: &Arc<Self>) {
        self.cancel_sim_tick_task().await;
        let weak = Arc::downgrade(self);
        let handle = tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(1));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                interval.tick().await;
                let Some(engine) = weak.upgrade() else {
                    break;
                };
                let ts_ms = Self::now_ms();
                let now = Instant::now();
                let mut st = engine.state.lock().unwrap_or_else(|e| e.into_inner());
                let Some(sim) = st.simulator.as_mut() else {
                    break;
                };
                let lines = sim.tick_1s();
                for line in lines {
                    Self::push_console(&mut st, ConsoleCategory::Rx, line.clone(), ts_ms);
                    Self::broadcast_raw_locked(&st, &line, ts_ms);
                    let events = st.registry.apply_hub_line(&line, ts_ms, now);
                    for ev in &events {
                        Self::broadcast_locked(&st, ev);
                    }
                }
            }
        });
        *self.sim_tick_task.lock().await = Some(handle);
    }

    /// Spawns a virtual ToyBomb or QuestBox inside Virtual Test Mode.
    pub async fn spawn_virtual_prop(&self, kind: DeviceKind) -> Result<u8, (ErrorCode, String)> {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let Some(sim) = st.simulator.as_mut() else {
            return Err((
                ErrorCode::UnsupportedCommand,
                "Virtual Test Mode must be enabled before adding virtual props".to_string(),
            ));
        };
        let (id, lines) = sim.add_virtual_prop(kind)?;
        for line in lines {
            Self::push_console(&mut st, ConsoleCategory::Rx, line.clone(), ts_ms);
            Self::broadcast_raw_locked(&st, &line, ts_ms);
            let events = st.registry.apply_hub_line(&line, ts_ms, now);
            for ev in &events {
                Self::broadcast_locked(&st, ev);
            }
        }
        if let Some(ev) = st.registry.set_device_source(id, DeviceSource::Virtual) {
            Self::broadcast_locked(&st, &ServerMessage::DeviceUpdated { ts_ms, device: ev });
        }
        Ok(id)
    }

    fn dispatch_emulate_bomb_wire_cut(
        &self,
        req_id: Option<String>,
        cmd_name: String,
        box_id: u8,
        wire: BombWireKind,
        ts_ms: u64,
    ) -> ServerMessage {
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let Some(sim) = st.simulator.as_mut() else {
            return ServerMessage::Error {
                req_id,
                command: Some(cmd_name),
                code: ErrorCode::UnsupportedCommand,
                message: "emulate_bomb_wire_cut requires Virtual Test Mode".to_string(),
                ts_ms,
            };
        };
        match sim.emulate_bomb_wire_cut(box_id, wire) {
            Ok(lines) => {
                for line in lines {
                    Self::push_console(&mut st, ConsoleCategory::Rx, line.clone(), ts_ms);
                    Self::broadcast_raw_locked(&st, &line, ts_ms);
                    let events = st.registry.apply_hub_line(&line, ts_ms, now);
                    for ev in &events {
                        Self::broadcast_locked(&st, ev);
                    }
                }
                ServerMessage::Ack {
                    req_id,
                    command: cmd_name,
                    ts_ms,
                    data: None,
                }
            }
            Err((code, message)) => ServerMessage::Error {
                req_id,
                command: Some(cmd_name),
                code,
                message,
                ts_ms,
            },
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn dispatch_emulate_quest_box_rfid(
        &self,
        req_id: Option<String>,
        cmd_name: String,
        box_id: u8,
        uid: &str,
        label: Option<&str>,
        authorized: Option<bool>,
        lock_mask: Option<u8>,
        ts_ms: u64,
    ) -> ServerMessage {
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let Some(sim) = st.simulator.as_mut() else {
            return ServerMessage::Error {
                req_id,
                command: Some(cmd_name),
                code: ErrorCode::UnsupportedCommand,
                message: "emulate_quest_box_rfid requires Virtual Test Mode".to_string(),
                ts_ms,
            };
        };
        match sim.emulate_quest_box_rfid(box_id, uid, label, authorized, lock_mask) {
            Ok(lines) => {
                for line in lines {
                    Self::push_console(&mut st, ConsoleCategory::Rx, line.clone(), ts_ms);
                    Self::broadcast_raw_locked(&st, &line, ts_ms);
                    let events = st.registry.apply_hub_line(&line, ts_ms, now);
                    for ev in &events {
                        Self::broadcast_locked(&st, ev);
                    }
                }
                ServerMessage::Ack {
                    req_id,
                    command: cmd_name,
                    ts_ms,
                    data: None,
                }
            }
            Err((code, message)) => ServerMessage::Error {
                req_id,
                command: Some(cmd_name),
                code,
                message,
                ts_ms,
            },
        }
    }

    /// Attaches a hardware writer channel (used by Serial/BLE transports and tests).
    pub async fn attach_hardware_transport(
        &self,
        kind: TransportKind,
        target: String,
        display_name: Option<String>,
        writer: mpsc::Sender<String>,
    ) {
        let _op_guard = self.transport_op.lock().await;
        self.cancel_reconnect_task().await;
        self.teardown_active_transport().await;

        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.simulator = None;
        st.phone_ap_status = PhoneApStatus::default();
        st.registry.clear_non_lan_phones();
        st.hardware_tx = Some(writer);
        st.last_rx_at = Some(now);
        st.auto_reconnect_paused = false;
        st.transport_status = TransportStatus {
            state: TransportState::Connected,
            kind,
            target: Some(target),
            display_name,
            reconnect_attempt: 0,
            last_rx_ms: Some(ts_ms),
            error: None,
            hub_fw_version: None,
            hub_radio: None,
        };
        Self::broadcast_locked(
            &st,
            &ServerMessage::TransportChanged {
                ts_ms,
                transport: st.transport_status.clone(),
            },
        );
        let snap = Self::snapshot_locked(&self.driver_version, &st);
        Self::broadcast_locked(
            &st,
            &ServerMessage::StateSnapshot { ts_ms, state: snap },
        );
    }

    /// Connects to a USB Serial Receiver Hub (`115200` 8N1) and saves it as `last_transport`.
    pub async fn connect_serial(
        self: &Arc<Self>,
        port_name: &str,
        display_name: Option<String>,
    ) -> Result<(), String> {
        let _op_guard = self.transport_op.lock().await;
        self.cancel_reconnect_task().await;
        self.open_serial_under_lock(port_name, display_name.clone())
            .await?;

        let mut cfg = self.config.write().await;
        cfg.last_transport = Some(LastTransportConfig {
            kind: TransportKind::Serial,
            target: port_name.to_string(),
            display_name,
        });
        Ok(())
    }

    async fn open_serial_under_lock(
        self: &Arc<Self>,
        port_name: &str,
        display_name: Option<String>,
    ) -> Result<(), String> {
        self.teardown_active_transport().await;

        {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.simulator = None;
            st.hardware_tx = None;
            st.phone_ap_status = PhoneApStatus::default();
            st.registry.clear_non_lan_phones();
            st.transport_status.hub_fw_version = None;
        }

        let engine_line = Arc::clone(self);
        let engine_drop = Arc::clone(self);
        let session = SerialSession::open(
            port_name,
            move |line| engine_line.on_hub_line(&line),
            move |reason| {
                tokio::spawn(async move {
                    engine_drop.handle_transport_loss(reason).await;
                });
            },
        )?;

        let writer = session.writer_tx.clone();
        {
            let mut guard = self.active_transport.lock().await;
            *guard = ActiveTransportHandle::Serial(session);
        }

        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let tx_for_ap = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let discovered_hub_fw = st.transport_status.hub_fw_version.clone();
            st.simulator = None;
            st.hardware_tx = Some(writer.clone());
            st.last_rx_at = Some(now);
            st.auto_reconnect_paused = false;
            st.transport_status = TransportStatus {
                state: TransportState::Connected,
                kind: TransportKind::Serial,
                target: Some(port_name.to_string()),
                display_name,
                reconnect_attempt: 0,
                last_rx_ms: Some(ts_ms),
                error: None,
                hub_fw_version: discovered_hub_fw,
                hub_radio: None,
            };
            Self::push_console(
                &mut st,
                ConsoleCategory::System,
                format!("Connected USB Serial: {port_name}"),
                ts_ms,
            );
            Self::broadcast_locked(
                &st,
                &ServerMessage::TransportChanged {
                    ts_ms,
                    transport: st.transport_status.clone(),
                },
            );
            let snap = Self::snapshot_locked(&self.driver_version, &st);
            Self::broadcast_locked(&st, &ServerMessage::StateSnapshot { ts_ms, state: snap });
            writer
        };
        let lang = {
            let cfg = self.config.read().await;
            if cfg.language.trim().eq_ignore_ascii_case("ru") {
                "ru"
            } else {
                "en"
            }
        };
        let _ = tx_for_ap.send(format!("SET_LANG:{lang}")).await;
        let _ = tx_for_ap.send("HUB_INFO".to_string()).await;
        let _ = tx_for_ap.send("LIST_DEVICES".to_string()).await;
        let _ = tx_for_ap.send("PHONE_AP:STATUS".to_string()).await;
        Ok(())
    }

    /// Connects to a BLE NUS Receiver Hub (`QuestHub-Receiver`) and saves it as `last_transport`.
    pub async fn connect_ble(
        self: &Arc<Self>,
        device_id: &str,
        display_name: Option<String>,
    ) -> Result<(), String> {
        let _op_guard = self.transport_op.lock().await;
        self.cancel_reconnect_task().await;
        self.open_ble_under_lock(device_id, display_name.clone())
            .await?;

        let mut cfg = self.config.write().await;
        cfg.last_transport = Some(LastTransportConfig {
            kind: TransportKind::Ble,
            target: device_id.to_string(),
            display_name,
        });
        Ok(())
    }

    async fn open_ble_under_lock(
        self: &Arc<Self>,
        device_id: &str,
        display_name: Option<String>,
    ) -> Result<(), String> {
        self.teardown_active_transport().await;

        {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.simulator = None;
            st.hardware_tx = None;
            st.phone_ap_status = PhoneApStatus::default();
            st.registry.clear_non_lan_phones();
            st.transport_status.hub_fw_version = None;
        }

        let engine_line = Arc::clone(self);
        let engine_drop = Arc::clone(self);
        let session = BleSession::connect(
            device_id,
            move |line| engine_line.on_hub_line(&line),
            move |reason| {
                tokio::spawn(async move {
                    engine_drop.handle_transport_loss(reason).await;
                });
            },
        )
        .await?;

        let writer = session.writer_tx.clone();
        let resolved_name = display_name.unwrap_or_else(|| session.display_name.clone());
        {
            let mut guard = self.active_transport.lock().await;
            *guard = ActiveTransportHandle::Ble(session);
        }

        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let writer_for_info = writer.clone();
        {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let discovered_hub_fw = st.transport_status.hub_fw_version.clone();
            st.simulator = None;
            st.hardware_tx = Some(writer);
            st.last_rx_at = Some(now);
            st.auto_reconnect_paused = false;
            st.transport_status = TransportStatus {
                state: TransportState::Connected,
                kind: TransportKind::Ble,
                target: Some(device_id.to_string()),
                display_name: Some(resolved_name.clone()),
                reconnect_attempt: 0,
                last_rx_ms: Some(ts_ms),
                error: None,
                hub_fw_version: discovered_hub_fw,
                hub_radio: None,
            };
            Self::push_console(
                &mut st,
                ConsoleCategory::System,
                format!("Connected BLE NUS: {resolved_name} ({device_id})"),
                ts_ms,
            );
            Self::broadcast_locked(
                &st,
                &ServerMessage::TransportChanged {
                    ts_ms,
                    transport: st.transport_status.clone(),
                },
            );
            let snap = Self::snapshot_locked(&self.driver_version, &st);
            Self::broadcast_locked(&st, &ServerMessage::StateSnapshot { ts_ms, state: snap });
        }
        let _ = writer_for_info.send("HUB_INFO".to_string()).await;
        Ok(())
    }

    /// Manually disconnects any active transport or Test Mode and pauses auto-reconnect.
    pub async fn disconnect(&self) {
        let _op_guard = self.transport_op.lock().await;
        self.cancel_reconnect_task().await;
        self.cancel_sim_tick_task().await;
        self.teardown_active_transport().await;

        let ts_ms = Self::now_ms();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        st.simulator = None;
        st.hardware_tx = None;
        st.last_rx_at = None;
        st.auto_reconnect_paused = true;
        st.phone_ap_status = PhoneApStatus::default();
        st.registry.clear_non_lan_phones();
        st.transport_status = TransportStatus {
            state: TransportState::Disconnected,
            kind: TransportKind::None,
            target: None,
            display_name: None,
            reconnect_attempt: 0,
            last_rx_ms: None,
            error: None,
            hub_fw_version: None,
            hub_radio: None,
        };
        Self::push_console(
            &mut st,
            ConsoleCategory::System,
            "Disconnected by user (auto-reconnect paused)".to_string(),
            ts_ms,
        );
        Self::broadcast_locked(
            &st,
            &ServerMessage::TransportChanged {
                ts_ms,
                transport: st.transport_status.clone(),
            },
        );
        let snap = Self::snapshot_locked(&self.driver_version, &st);
        Self::broadcast_locked(&st, &ServerMessage::StateSnapshot { ts_ms, state: snap });
    }

    /// Handles unexpected transport drop (EOF, BLE disconnect, or `9000 ms` heartbeat loss).
    /// Enters `Reconnecting` with capped backoff when `auto_reconnect` is enabled and unpaused.
    pub async fn handle_transport_loss(self: &Arc<Self>, reason: String) {
        let _op_guard = self.transport_op.lock().await;
        self.teardown_active_transport().await;

        let (auto_reconnect, last_target) = {
            let cfg = self.config.read().await;
            (cfg.auto_reconnect, cfg.last_transport.clone())
        };

        let ts_ms = Self::now_ms();
        let should_spawn_reconnect = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if st.simulator.is_some() {
                return;
            }
            if matches!(
                st.transport_status.state,
                TransportState::Disconnected | TransportState::Reconnecting
            ) {
                return;
            }
            let active_kind = st.transport_status.kind;
            let active_target = st.transport_status.target.clone();
            let active_name = st.transport_status.display_name.clone();

            st.hardware_tx = None;
            st.last_rx_at = None;
            st.phone_ap_status = PhoneApStatus::default();
            st.registry.clear_non_lan_phones();

            let can_retry = auto_reconnect
                && !st.auto_reconnect_paused
                && matches!(active_kind, TransportKind::Serial | TransportKind::Ble)
                && (active_target.is_some() || last_target.is_some());

            if can_retry {
                st.transport_status = TransportStatus {
                    state: TransportState::Reconnecting,
                    kind: active_kind,
                    target: active_target.clone(),
                    display_name: active_name.clone(),
                    reconnect_attempt: 1,
                    last_rx_ms: None,
                    error: Some(reason.clone()),
                    hub_fw_version: None,
                    hub_radio: None,
                };
            } else {
                st.transport_status = TransportStatus {
                    state: TransportState::Disconnected,
                    kind: TransportKind::None,
                    target: None,
                    display_name: None,
                    reconnect_attempt: 0,
                    last_rx_ms: None,
                    error: Some(reason.clone()),
                    hub_fw_version: None,
                    hub_radio: None,
                };
            }

            Self::push_console(
                &mut st,
                ConsoleCategory::System,
                format!("Transport lost: {reason}"),
                ts_ms,
            );
            Self::broadcast_locked(
                &st,
                &ServerMessage::TransportChanged {
                    ts_ms,
                    transport: st.transport_status.clone(),
                },
            );
            let snap = Self::snapshot_locked(&self.driver_version, &st);
            Self::broadcast_locked(&st, &ServerMessage::StateSnapshot { ts_ms, state: snap });

            can_retry.then(|| {
                last_target.unwrap_or(LastTransportConfig {
                    kind: active_kind,
                    target: active_target.unwrap_or_default(),
                    display_name: active_name,
                })
            })
        };

        if let Some(target) = should_spawn_reconnect {
            let mut guard = self.reconnect_task.lock().await;
            if let Some(prev) = guard.take() {
                prev.abort();
            }
            let engine = Arc::clone(self);
            *guard = Some(tokio::spawn(async move {
                engine.reconnect_loop(target).await;
            }));
        }
    }

    fn reconnect_loop(
        self: Arc<Self>,
        target: LastTransportConfig,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = ()> + Send>> {
        Box::pin(async move {
            let mut attempt = 1u32;
            loop {
                tokio::time::sleep(reconnect_backoff(attempt)).await;

                let _op_guard = self.transport_op.lock().await;
                let should_continue = {
                    let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
                    !st.auto_reconnect_paused
                        && st.transport_status.state == TransportState::Reconnecting
                };
                if !should_continue || !self.config.read().await.auto_reconnect {
                    break;
                }

                let res = match target.kind {
                    TransportKind::Serial => {
                        self.open_serial_under_lock(&target.target, target.display_name.clone())
                            .await
                    }
                    TransportKind::Ble => {
                        self.open_ble_under_lock(&target.target, target.display_name.clone())
                            .await
                    }
                    _ => break,
                };

                match res {
                    Ok(()) => break,
                    Err(err) => {
                        attempt = attempt.saturating_add(1);
                        let ts_ms = Self::now_ms();
                        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
                        if st.transport_status.state != TransportState::Reconnecting {
                            break;
                        }
                        st.transport_status.reconnect_attempt = attempt;
                        st.transport_status.error = Some(err);
                        Self::broadcast_locked(
                            &st,
                            &ServerMessage::TransportChanged {
                                ts_ms,
                                transport: st.transport_status.clone(),
                            },
                        );
                    }
                }
            }
        })
    }

    /// Spawns a background watchdog checking `last_rx_at` against `timeout` for connected
    /// physical transports (`Serial` / `Ble`).
    pub fn spawn_heartbeat_watchdog(
        self: &Arc<Self>,
        timeout: Duration,
        poll_interval: Duration,
    ) -> JoinHandle<()> {
        let engine = Arc::clone(self);
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(poll_interval).await;
                let timed_out = {
                    let st = engine.state.lock().unwrap_or_else(|e| e.into_inner());
                    st.transport_status.state == TransportState::Connected
                        && matches!(
                            st.transport_status.kind,
                            TransportKind::Serial | TransportKind::Ble
                        )
                        && st
                            .last_rx_at
                            .is_some_and(|t| t.elapsed() > timeout)
                };
                if timed_out {
                    engine
                        .handle_transport_loss(format!(
                            "Heartbeat timeout (>{} ms without Hub telemetry)",
                            timeout.as_millis()
                        ))
                        .await;
                }
                engine.prune_expired_phones();
            }
        })
    }

    /// Sends an internal Hub ASCII line (used by `ota.rs` for `ENTER_OTA:<id>`).
    pub async fn send_internal_hub_line(&self, line: &str) -> Result<(), String> {
        let ts_ms = Self::now_ms();
        let hw_tx = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if st.simulator.is_some() {
                return Err("Cannot send physical Hub command while Test Mode is active".to_string());
            }
            let Some(tx) = st.hardware_tx.clone() else {
                return Err("Receiver Hub is not connected".to_string());
            };
            Self::push_console(&mut st, ConsoleCategory::Tx, line.to_string(), ts_ms);
            tx
        };
        hw_tx
            .send(line.to_string())
            .await
            .map_err(|_| "Failed to send command to Receiver Hub".to_string())
    }

    /// Processes a single incoming Hub ASCII telemetry line (from Serial, BLE, or tests).
    pub fn on_hub_line(self: &Arc<Self>, raw_line: &str) {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            return;
        }
        let ts_ms = Self::now_ms();
        let now = Instant::now();

        let schedule_flush = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.last_rx_at = Some(now);
            st.transport_status.last_rx_ms = Some(ts_ms);
            Self::push_console(&mut st, ConsoleCategory::Rx, trimmed.to_string(), ts_ms);

            let raw_msg = ServerMessage::RawRx {
                ts_ms,
                line: trimmed.to_string(),
            };
            Self::broadcast_locked(&st, &raw_msg);

            let events = st.registry.apply_hub_line(trimmed, ts_ms, now);
            for ev in &events {
                if let ServerMessage::DeviceConnected { device, .. } = ev {
                    let mut ext_ids = st.registry.external_box_ids();
                    ext_ids.insert(device.box_id);
                    Self::evict_phone_collisions_locked(&mut st, &ext_ids, ts_ms, now);
                }
                Self::broadcast_locked(&st, ev);
            }
            Self::apply_hub_metadata_locked(&mut st, trimmed, ts_ms);
            st.registry.has_pending_locked_attempt()
        };

        if schedule_flush {
            let engine = Arc::clone(self);
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(LOCKED_ATTEMPT_LOOKAHEAD_MS)).await;
                let mut st = engine.state.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(ev) = st.registry.flush_pending_locked_attempt() {
                    Self::broadcast_locked(&st, &ev);
                }
            });
        }
    }

    /// Processes a single parsed `ClientMessage` from a WebSocket client, returning the
    /// synchronous `ServerMessage` (`Ack` or `Error`) to send back to that caller.
    pub async fn handle_client_message(
        self: &Arc<Self>,
        client_id: &str,
        msg: ClientMessage,
    ) -> ServerMessage {
        let req_id = msg.req_id.clone();
        let cmd_name = msg.command.command_name().to_string();
        let ts_ms = Self::now_ms();

        match msg.command {
            ClientCommand::Hello {
                client_name,
                protocol_version,
                subscribe_raw,
                ..
            } => {
                if protocol_version != PROTOCOL_VERSION {
                    return ServerMessage::Error {
                        req_id,
                        command: Some(cmd_name),
                        code: ErrorCode::InvalidParams,
                        message: format!(
                            "Unsupported protocol_version {protocol_version}; expected {PROTOCOL_VERSION}"
                        ),
                        ts_ms,
                    };
                }
                let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(rec) = st.clients.get_mut(client_id) {
                    rec.client_name = client_name;
                    rec.subscribe_raw = subscribe_raw;
                }
                let snap = Self::snapshot_locked(&self.driver_version, &st);
                ServerMessage::Ack {
                    req_id,
                    command: cmd_name,
                    ts_ms,
                    data: Some(AckData::Hello {
                        client_id: client_id.to_string(),
                        state: Box::new(snap),
                    }),
                }
            }
            ClientCommand::Ping => ServerMessage::Ack {
                req_id,
                command: cmd_name,
                ts_ms,
                data: Some(AckData::Pong {
                    pong: true,
                    server_ts_ms: ts_ms,
                }),
            },
            ClientCommand::GetState => {
                let snap = self.snapshot();
                ServerMessage::Ack {
                    req_id,
                    command: cmd_name,
                    ts_ms,
                    data: Some(AckData::State(Box::new(snap))),
                }
            }
            ClientCommand::ClaimControl { force } => {
                let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
                let client_name = st
                    .clients
                    .get(client_id)
                    .map(|c| c.client_name.clone())
                    .unwrap_or_else(|| "Unknown".to_string());

                match st.lease.claim(client_id, &client_name, force, ts_ms) {
                    Ok(ClaimOutcome::AlreadyHeld(info)) => ServerMessage::Ack {
                        req_id,
                        command: cmd_name,
                        ts_ms,
                        data: Some(AckData::Controller(info)),
                    },
                    Ok(ClaimOutcome::Claimed(info)) => {
                        Self::broadcast_locked(
                            &st,
                            &ServerMessage::ControlChanged {
                                ts_ms,
                                controller: Some(info.clone()),
                                reason: ControlChangeReason::Claimed,
                            },
                        );
                        ServerMessage::Ack {
                            req_id,
                            command: cmd_name,
                            ts_ms,
                            data: Some(AckData::Controller(info)),
                        }
                    }
                    Ok(ClaimOutcome::TakenOver { previous, current }) => {
                        if let Some(prev_client) = st.clients.get(&previous.client_id) {
                            let _ = prev_client.tx.try_send(ServerMessage::ControlRevoked {
                                ts_ms,
                                new_controller: current.clone(),
                            });
                        }
                        Self::broadcast_locked(
                            &st,
                            &ServerMessage::ControlChanged {
                                ts_ms,
                                controller: Some(current.clone()),
                                reason: ControlChangeReason::Forced,
                            },
                        );
                        ServerMessage::Ack {
                            req_id,
                            command: cmd_name,
                            ts_ms,
                            data: Some(AckData::Controller(current)),
                        }
                    }
                    Err((code, message)) => ServerMessage::Error {
                        req_id,
                        command: Some(cmd_name),
                        code,
                        message,
                        ts_ms,
                    },
                }
            }
            ClientCommand::ReleaseControl { restore_standby } => {
                let mut hw_tx_to_restore = None;
                {
                    let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
                    match st.lease.release_by_client(client_id) {
                        Ok(false) => {
                            return ServerMessage::Ack {
                                req_id,
                                command: cmd_name,
                                ts_ms,
                                data: None,
                            };
                        }
                        Ok(true) => {
                            if restore_standby {
                                hw_tx_to_restore = Self::apply_restore_standby_locked(&mut st, ts_ms);
                            }
                            Self::broadcast_locked(
                                &st,
                                &ServerMessage::ControlChanged {
                                    ts_ms,
                                    controller: None,
                                    reason: ControlChangeReason::Released,
                                },
                            );
                        }
                        Err((code, message)) => {
                            return ServerMessage::Error {
                                req_id,
                                command: Some(cmd_name),
                                code,
                                message,
                                ts_ms,
                            };
                        }
                    }
                }
                if let Some(tx) = hw_tx_to_restore {
                    let _ = tx.send("RESTORE_STANDBY".to_string()).await;
                }
                ServerMessage::Ack {
                    req_id,
                    command: cmd_name,
                    ts_ms,
                    data: None,
                }
            }
            other => {
                self.dispatch_hardware_command_inner(client_id, req_id, other, ts_ms, true)
                    .await
            }
        }
    }

    /// Dispatches a hardware/simulator command from the local GPUI operator UI without
    /// claiming or stealing an external WebSocket client's Active Controller lease.
    pub async fn execute_operator_command(self: &Arc<Self>, cmd: ClientCommand) -> ServerMessage {
        let ts_ms = Self::now_ms();
        if !cmd.requires_transport_and_lease() {
            return ServerMessage::Error {
                req_id: None,
                command: Some(cmd.command_name().to_string()),
                code: ErrorCode::InvalidParams,
                message: "Session/lease commands must not be sent via execute_operator_command"
                    .to_string(),
                ts_ms,
            };
        }
        self.dispatch_hardware_command_inner("operator-ui", None, cmd, ts_ms, false)
            .await
    }

    /// Executes a hardware/simulator command on behalf of `client_id` (auto-claiming when unclaimed)
    /// or for MCP (`force_control = true` when invoked by an agent).
    pub async fn execute_mcp_command(
        self: &Arc<Self>,
        cmd: ClientCommand,
        force_control: bool,
    ) -> ServerMessage {
        let ts_ms = Self::now_ms();
        if !cmd.requires_transport_and_lease() {
            return ServerMessage::Error {
                req_id: None,
                command: Some(cmd.command_name().to_string()),
                code: ErrorCode::InvalidParams,
                message: "Session/lease commands must not be sent via send_hardware_command"
                    .to_string(),
                ts_ms,
            };
        }

        if force_control {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if let Ok(ClaimOutcome::TakenOver { previous, current }) =
                st.lease.claim("mcp-agent", "MCP Agent", true, ts_ms)
            {
                if let Some(prev) = st.clients.get(&previous.client_id) {
                    let _ = prev.tx.try_send(ServerMessage::ControlRevoked {
                        ts_ms,
                        new_controller: current.clone(),
                    });
                }
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::ControlChanged {
                        ts_ms,
                        controller: Some(current),
                        reason: ControlChangeReason::Forced,
                    },
                );
            }
        }

        self.dispatch_hardware_command_inner("mcp-agent", None, cmd, ts_ms, true)
            .await
    }

    async fn dispatch_hardware_command_inner(
        self: &Arc<Self>,
        client_id: &str,
        req_id: Option<String>,
        cmd: ClientCommand,
        ts_ms: u64,
        check_lease: bool,
    ) -> ServerMessage {
        let cmd_name = cmd.command_name().to_string();

        // Validate parameters before acquiring lease
        if let ClientCommand::EmulateEvent { box_id, event } = cmd {
            if let Err((code, message)) = validate_box_id(box_id) {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code,
                    message,
                    ts_ms,
                };
            }
            return self
                .dispatch_emulate_event_inner(
                    client_id,
                    req_id,
                    cmd_name,
                    box_id,
                    event,
                    ts_ms,
                    check_lease,
                )
                .await;
        }

        if let ClientCommand::EmulateBombWireCut { box_id, wire } = cmd {
            return self.dispatch_emulate_bomb_wire_cut(req_id, cmd_name, box_id, wire, ts_ms);
        }

        if let ClientCommand::EmulateQuestBoxRfid {
            box_id,
            uid,
            label,
            authorized,
            lock_mask,
        } = cmd
        {
            return self.dispatch_emulate_quest_box_rfid(
                req_id,
                cmd_name,
                box_id,
                &uid,
                label.as_deref(),
                authorized,
                lock_mask,
                ts_ms,
            );
        }

        let ascii_line = match encode_hub_command(&cmd) {
            Ok(Some(line)) => line,
            Ok(None) => {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code: ErrorCode::UnsupportedCommand,
                    message: "Unsupported hardware command".to_string(),
                    ts_ms,
                };
            }
            Err((code, message)) => {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code,
                    message,
                    ts_ms,
                };
            }
        };

        let hw_tx_opt: Option<mpsc::Sender<String>>;
        let list_devices_data: Option<AckData>;

        let single_target = PhoneManager::validate_single_box_target(&cmd).unwrap_or(None);

        {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if !Self::is_writable_locked(&st) {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code: ErrorCode::NotConnected,
                    message: "No active Receiver Hub transport, Virtual Test Mode, or Phone Remote"
                        .to_string(),
                    ts_ms,
                };
            }

            if check_lease {
                let client_name = st
                    .clients
                    .get(client_id)
                    .map(|c| c.client_name.clone())
                    .unwrap_or_else(|| {
                        if client_id == "mcp-agent" {
                            "MCP Agent".to_string()
                        } else {
                            "Client".to_string()
                        }
                    });

                match st.lease.ensure_write_access(client_id, &client_name, ts_ms) {
                    Ok(Some(auto_claimed)) => {
                        Self::broadcast_locked(
                            &st,
                            &ServerMessage::ControlChanged {
                                ts_ms,
                                controller: Some(auto_claimed),
                                reason: ControlChangeReason::AutoClaimed,
                            },
                        );
                    }
                    Ok(None) => {}
                    Err((code, message)) => {
                        return ServerMessage::Error {
                            req_id,
                            command: Some(cmd_name),
                            code,
                            message,
                            ts_ms,
                        };
                    }
                }
            }

            let now = Instant::now();
            st.registry.record_command_sent(&cmd, now);
            Self::push_console(&mut st, ConsoleCategory::Tx, ascii_line.clone(), ts_ms);

            let target_is_lan_phone = single_target.is_some_and(|id| st.phone_manager.contains(id));

            if target_is_lan_phone {
                let phone_lines = st.phone_manager.apply_command(&cmd);
                let affected = single_target.unwrap_or(0);
                Self::apply_phone_lines_locked(&mut st, phone_lines, &[affected], ts_ms, now);
                hw_tx_opt = None;
            } else {
                // Fan out broadcast/multi-box commands to LAN phones alongside any physical/virtual hub
                if single_target.is_none() && st.phone_manager.has_any_slot() {
                    let phone_ids = st.phone_manager.slot_ids();
                    let phone_lines = st.phone_manager.apply_command(&cmd);
                    Self::apply_phone_lines_locked(&mut st, phone_lines, &phone_ids, ts_ms, now);
                }

                if let Some(sim) = st.simulator.as_mut() {
                    let out_lines = sim.execute_ascii_line(&ascii_line);
                    Self::apply_sim_lines_locked(&mut st, out_lines, ts_ms, now);
                    hw_tx_opt = None;
                } else if let Some(tx) = st.hardware_tx.clone() {
                    hw_tx_opt = Some(tx);
                } else if single_target.is_none() && st.phone_manager.has_any_slot() {
                    hw_tx_opt = None;
                } else {
                    return ServerMessage::Error {
                        req_id,
                        command: Some(cmd_name),
                        code: ErrorCode::InvalidBoxId,
                        message: "Target box is not active on any connected transport".to_string(),
                        ts_ms,
                    };
                }
            }

            list_devices_data = if matches!(cmd, ClientCommand::ListDevices) {
                Some(AckData::Devices {
                    devices: Self::snapshot_locked(&self.driver_version, &st).devices,
                })
            } else {
                None
            };
        }

        if let Some(tx) = hw_tx_opt {
            if tx.send(ascii_line).await.is_err() {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code: ErrorCode::TransportError,
                    message: "Failed to queue command on hardware transport".to_string(),
                    ts_ms,
                };
            }
        }

        ServerMessage::Ack {
            req_id,
            command: cmd_name,
            ts_ms,
            data: list_devices_data,
        }
    }

    #[allow(clippy::too_many_arguments)]
    async fn dispatch_emulate_event_inner(
        self: &Arc<Self>,
        client_id: &str,
        req_id: Option<String>,
        cmd_name: String,
        box_id: u8,
        event: EmulateEventKind,
        ts_ms: u64,
        check_lease: bool,
    ) -> ServerMessage {
        let schedule_flush = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if !Self::is_writable_locked(&st) {
                return ServerMessage::Error {
                    req_id,
                    command: Some(cmd_name),
                    code: ErrorCode::NotConnected,
                    message: "No active Receiver Hub transport, Virtual Test Mode, or Phone Remote"
                        .to_string(),
                    ts_ms,
                };
            }

            if check_lease {
                let client_name = st
                    .clients
                    .get(client_id)
                    .map(|c| c.client_name.clone())
                    .unwrap_or_else(|| "MCP Agent".to_string());
                match st.lease.ensure_write_access(client_id, &client_name, ts_ms) {
                    Ok(Some(auto_claimed)) => {
                        Self::broadcast_locked(
                            &st,
                            &ServerMessage::ControlChanged {
                                ts_ms,
                                controller: Some(auto_claimed),
                                reason: ControlChangeReason::AutoClaimed,
                            },
                        );
                    }
                    Ok(None) => {}
                    Err((code, message)) => {
                        return ServerMessage::Error {
                            req_id,
                            command: Some(cmd_name),
                            code,
                            message,
                            ts_ms,
                        };
                    }
                }
            }

            let lines = if st.phone_manager.contains(box_id) {
                st.phone_manager
                    .apply_command(&ClientCommand::EmulateEvent { box_id, event })
            } else if let Some(sim) = st.simulator.as_mut() {
                match sim.emulate_event(box_id, event) {
                    Ok(l) => l,
                    Err((code, message)) => {
                        return ServerMessage::Error {
                            req_id,
                            command: Some(cmd_name),
                            code,
                            message,
                            ts_ms,
                        };
                    }
                }
            } else {
                let Some(dev) = st.registry.get(box_id) else {
                    return ServerMessage::Error {
                        req_id,
                        command: Some(cmd_name),
                        code: ErrorCode::InvalidBoxId,
                        message: format!("Box {box_id} is not active"),
                        ts_ms,
                    };
                };
                match event {
                    EmulateEventKind::Pressed => {
                        if dev.locked {
                            vec![format!("BOX_ID:{box_id}:STATUS:LOCKED")]
                        } else {
                            vec![format!("BOX_ID:{box_id}:STATUS:PRESSED")]
                        }
                    }
                    EmulateEventKind::Released => vec![format!("BOX_ID:{box_id}:EVENT:RELEASED")],
                    EmulateEventKind::LongPress => {
                        vec![format!("BOX_ID:{box_id}:EVENT:LONG_PRESS")]
                    }
                }
            };
            let now = Instant::now();
            Self::apply_sim_lines_locked(&mut st, lines, ts_ms, now);
            st.registry.has_pending_locked_attempt()
        };

        if schedule_flush {
            let engine = Arc::clone(self);
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(LOCKED_ATTEMPT_LOOKAHEAD_MS)).await;
                let mut st = engine.state.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(ev) = st.registry.flush_pending_locked_attempt() {
                    Self::broadcast_locked(&st, &ev);
                }
            });
        }

        ServerMessage::Ack {
            req_id,
            command: cmd_name,
            ts_ms,
            data: None,
        }
    }

    fn apply_sim_lines_locked(
        st: &mut EngineState,
        lines: Vec<String>,
        ts_ms: u64,
        now: Instant,
    ) {
        for line in lines {
            Self::push_console(st, ConsoleCategory::Rx, line.clone(), ts_ms);
            Self::broadcast_locked(
                st,
                &ServerMessage::RawRx {
                    ts_ms,
                    line: line.clone(),
                },
            );
            let events = st.registry.apply_hub_line(&line, ts_ms, now);
            for ev in &events {
                Self::broadcast_locked(st, ev);
            }
            Self::apply_hub_metadata_locked(st, &line, ts_ms);
        }
    }

    fn apply_phone_lines_locked(
        st: &mut EngineState,
        lines: Vec<String>,
        phone_ids: &[u8],
        ts_ms: u64,
        now: Instant,
    ) {
        for id in phone_ids {
            if st.phone_manager.contains(*id) {
                st.registry.set_device_source(*id, DeviceSource::PhoneLan);
            }
        }
        for line in lines {
            Self::push_console(st, ConsoleCategory::Rx, line.clone(), ts_ms);
            Self::broadcast_locked(
                st,
                &ServerMessage::RawRx {
                    ts_ms,
                    line: line.clone(),
                },
            );
            let events = st.registry.apply_hub_line(&line, ts_ms, now);
            for mut ev in events {
                if let ServerMessage::DeviceConnected { device, .. }
                | ServerMessage::DeviceUpdated { device, .. } = &mut ev
                {
                    if st.phone_manager.contains(device.box_id) {
                        device.source = DeviceSource::PhoneLan;
                        st.registry
                            .set_device_source(device.box_id, DeviceSource::PhoneLan);
                    }
                }
                Self::broadcast_locked(st, &ev);
            }
        }
    }

    fn evict_phone_collisions_locked(
        st: &mut EngineState,
        external_ids: &std::collections::BTreeSet<u8>,
        ts_ms: u64,
        now: Instant,
    ) {
        let moved = st
            .phone_manager
            .evict_collisions(external_ids, &st.box_names);
        for (old_id, new_id_opt, new_lines) in moved {
            if let Some(new_id) = new_id_opt {
                Self::apply_phone_lines_locked(st, new_lines, &[new_id], ts_ms, now);
                Self::push_console(
                    st,
                    ConsoleCategory::System,
                    format!("Moved phone button from Box {old_id} to Box {new_id} (physical box collision)"),
                    ts_ms,
                );
            } else {
                Self::push_console(
                    st,
                    ConsoleCategory::System,
                    format!("Dropped phone button on Box {old_id} (all 10 slots full)"),
                    ts_ms,
                );
            }
        }
    }

    fn apply_hub_metadata_locked(st: &mut EngineState, raw_line: &str, ts_ms: u64) {
        match crate::codec::decode_hub_line(raw_line) {
            HubLine::HubFirmware { fw_version } => {
                if st.transport_status.hub_fw_version.as_deref() != Some(fw_version.as_str()) {
                    st.transport_status.hub_fw_version = Some(fw_version);
                    Self::broadcast_locked(
                        st,
                        &ServerMessage::TransportChanged {
                            ts_ms,
                            transport: st.transport_status.clone(),
                        },
                    );
                }
            }
            HubLine::HubRadio {
                channel,
                mac,
                pairing_open,
            } => {
                let next = HubRadioInfo {
                    channel,
                    mac,
                    pairing_open,
                };
                if st.transport_status.hub_radio.as_ref() != Some(&next) {
                    st.transport_status.hub_radio = Some(next);
                    Self::broadcast_locked(
                        st,
                        &ServerMessage::TransportChanged {
                            ts_ms,
                            transport: st.transport_status.clone(),
                        },
                    );
                }
            }
            HubLine::PhoneApStatus {
                active,
                ssid,
                password,
                ip,
                error,
            } => {
                st.phone_ap_status.active = active;
                if let Some(s) = ssid {
                    st.phone_ap_status.ssid = s;
                }
                if let Some(p) = password {
                    st.phone_ap_status.password = p;
                }
                if let Some(addr) = ip {
                    st.phone_ap_status.ip = addr;
                }
                st.phone_ap_status.error = error;
            }
            HubLine::BoxName { box_id, name } => {
                if name.is_empty() {
                    st.box_names.remove(&box_id);
                } else {
                    st.box_names.insert(box_id, name);
                }
            }
            _ => {}
        }
    }

    fn apply_restore_standby_locked(
        st: &mut EngineState,
        ts_ms: u64,
    ) -> Option<mpsc::Sender<String>> {
        if !Self::is_writable_locked(st) {
            return None;
        }
        Self::push_console(
            st,
            ConsoleCategory::Tx,
            "RESTORE_STANDBY".to_string(),
            ts_ms,
        );
        if st.phone_manager.has_any_slot() {
            let phone_ids = st.phone_manager.slot_ids();
            let lines = st
                .phone_manager
                .apply_command(&ClientCommand::RestoreStandby);
            Self::apply_phone_lines_locked(st, lines, &phone_ids, ts_ms, Instant::now());
        }
        if let Some(sim) = st.simulator.as_mut() {
            let out = sim.execute_ascii_line("RESTORE_STANDBY");
            Self::apply_sim_lines_locked(st, out, ts_ms, Instant::now());
            None
        } else {
            st.hardware_tx.clone()
        }
    }

    // --- Smartphone Remote Button Lifecycle ---

    pub fn phone_join(
        &self,
        token: &str,
        name: &str,
        tx: mpsc::Sender<PhoneServerMsg>,
    ) -> Result<(u8, u64, PhoneServerMsg), (String, String)> {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let ext_ids = st.registry.external_box_ids();
        let box_names_snapshot = st.box_names.clone();
        let (box_id, session_id, _is_new, effective_name, joined, lines) = st
            .phone_manager
            .join_phone(token, name, &ext_ids, &box_names_snapshot, tx, now)?;
        if let Some(n) = effective_name {
            st.box_names.insert(box_id, n);
        }
        Self::apply_phone_lines_locked(&mut st, lines, &[box_id], ts_ms, now);
        Self::push_console(
            &mut st,
            ConsoleCategory::System,
            format!("Phone remote joined as Box {box_id}"),
            ts_ms,
        );
        Ok((box_id, session_id, joined))
    }

    pub fn phone_set_name(&self, box_id: u8, session_id: u64, raw_name: &str) {
        let ts_ms = Self::now_ms();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let Some(clean_opt) = st.phone_manager.set_player_name(box_id, session_id, raw_name) else {
            return;
        };
        match &clean_opt {
            Some(val) => {
                st.box_names.insert(box_id, val.clone());
            }
            None => {
                st.box_names.remove(&box_id);
            }
        }
        if let Some(updated) = st.registry.set_device_name(box_id, clean_opt) {
            Self::broadcast_locked(
                &st,
                &ServerMessage::DeviceUpdated {
                    ts_ms,
                    device: updated,
                },
            );
        }
    }

    pub fn phone_input(self: &Arc<Self>, box_id: u8, session_id: u64, event: EmulateEventKind) {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let schedule_flush = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let lines = st.phone_manager.handle_input(box_id, session_id, event);
            if lines.is_empty() {
                return;
            }
            Self::apply_phone_lines_locked(&mut st, lines, &[box_id], ts_ms, now);
            st.registry.has_pending_locked_attempt()
        };
        if schedule_flush {
            let engine = Arc::clone(self);
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(LOCKED_ATTEMPT_LOOKAHEAD_MS)).await;
                let mut st = engine.state.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(ev) = st.registry.flush_pending_locked_attempt() {
                    Self::broadcast_locked(&st, &ev);
                }
            });
        }
    }

    pub fn phone_disconnect(&self, box_id: u8, session_id: u64) {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let lines = st.phone_manager.disconnect_phone(box_id, session_id, now);
        if !lines.is_empty() {
            Self::apply_phone_lines_locked(&mut st, lines, &[box_id], ts_ms, now);
        }
    }

    pub fn prune_expired_phones(&self) {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let pruned = st.phone_manager.prune_expired(now);
        for (id, lines) in pruned {
            Self::apply_phone_lines_locked(&mut st, lines, &[id], ts_ms, now);
        }
    }

    pub fn kick_phone(&self, box_id: u8) {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let lines = st.phone_manager.kick_phone(box_id);
        if !lines.is_empty() {
            Self::apply_phone_lines_locked(&mut st, lines, &[box_id], ts_ms, now);
            Self::push_console(
                &mut st,
                ConsoleCategory::System,
                format!("Disconnected phone button on Box {box_id}"),
                ts_ms,
            );
        }
    }

    pub fn disconnect_all_lan_phones(&self) {
        let ts_ms = Self::now_ms();
        let now = Instant::now();
        let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let all = st.phone_manager.disconnect_all();
        for (id, lines) in all {
            Self::apply_phone_lines_locked(&mut st, lines, &[id], ts_ms, now);
        }
    }

    pub async fn set_language(&self, raw_lang: &str) {
        let norm = if raw_lang.trim().eq_ignore_ascii_case("ru") {
            "ru"
        } else {
            "en"
        };
        {
            let mut cfg = self.config.write().await;
            cfg.language = norm.to_string();
        }
        let hw_tx = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.phone_manager.set_language(norm);
            if st.transport_status.state == TransportState::Connected
                && st.transport_status.kind == TransportKind::Serial
            {
                st.hardware_tx.clone()
            } else {
                None
            }
        };
        if let Some(tx) = hw_tx {
            let _ = tx.send(format!("SET_LANG:{norm}")).await;
        }
    }

    pub async fn start_receiver_phone_ap(&self) -> Result<(), String> {
        let (ssid, pass, lang) = {
            let cfg = self.config.read().await;
            let lang = if cfg.language.trim().eq_ignore_ascii_case("ru") {
                "ru"
            } else {
                "en"
            };
            (cfg.phone_ap_ssid.clone(), cfg.phone_ap_password.clone(), lang)
        };
        let hw_tx = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if st.transport_status.state != TransportState::Connected
                || st.transport_status.kind != TransportKind::Serial
            {
                return Err("Receiver Wi-Fi AP requires a connected USB Serial Receiver Hub".to_string());
            }
            if let crate::ota::HubFwSupport::Unsupported { current, required } =
                crate::ota::hub_fw_meets_min(
                    st.transport_status.hub_fw_version.as_deref(),
                    crate::ota::MIN_HUB_FW_PHONE_AP,
                )
            {
                let msg = format!(
                    "Receiver firmware v{current} does not support Wi-Fi Hotspot (requires v{}.{} or newer).",
                    required.0, required.1
                );
                st.phone_ap_status.error = Some(msg.clone());
                return Err(msg);
            }
            let Some(tx) = st.hardware_tx.clone() else {
                return Err("Receiver Hub writer is not ready".to_string());
            };
            st.phone_ap_status.error = None;
            tx
        };
        let _ = hw_tx.send(format!("SET_LANG:{lang}")).await;
        let cmd = format!("PHONE_AP:ON:{ssid}:{pass}");
        hw_tx
            .send(cmd)
            .await
            .map_err(|_| "Failed to send PHONE_AP:ON to Receiver Hub".to_string())
    }

    pub async fn stop_receiver_phone_ap(&self) -> Result<(), String> {
        let hw_tx = {
            let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if st.transport_status.state != TransportState::Connected {
                return Err("Receiver Hub is not connected".to_string());
            }
            st.hardware_tx
                .clone()
                .ok_or_else(|| "Receiver Hub writer is not ready".to_string())?
        };
        hw_tx
            .send("PHONE_AP:OFF".to_string())
            .await
            .map_err(|_| "Failed to send PHONE_AP:OFF to Receiver Hub".to_string())
    }

    /// Cleans up a disconnected WebSocket client and automatically issues `RESTORE_STANDBY`
    /// if that client held the Active Controller lease.
    pub async fn handle_client_disconnect(&self, client_id: &str) {
        let ts_ms = Self::now_ms();
        let hw_tx_to_restore = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            st.clients.remove(client_id);
            let was_holder = st.lease.release_on_disconnect(client_id);
            if was_holder {
                let tx = Self::apply_restore_standby_locked(&mut st, ts_ms);
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::ControlChanged {
                        ts_ms,
                        controller: None,
                        reason: ControlChangeReason::Disconnected,
                    },
                );
                tx
            } else {
                None
            }
        };

        if let Some(tx) = hw_tx_to_restore {
            let _ = tx.send("RESTORE_STANDBY".to_string()).await;
        }
    }

    /// Triggers `RESTORE_STANDBY` from the operator UI, system tray, or MCP tool.
    pub async fn restore_standby(&self) -> Result<(), (ErrorCode, String)> {
        let ts_ms = Self::now_ms();
        let hw_tx = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if !Self::is_writable_locked(&st) {
                return Err((
                    ErrorCode::NotConnected,
                    "No active Receiver Hub transport, Virtual Test Mode, or Phone Remote"
                        .to_string(),
                ));
            }
            Self::apply_restore_standby_locked(&mut st, ts_ms)
        };
        if let Some(tx) = hw_tx {
            tx.send("RESTORE_STANDBY".to_string()).await.map_err(|_| {
                (
                    ErrorCode::TransportError,
                    "Failed to queue RESTORE_STANDBY on hardware transport".to_string(),
                )
            })?;
        }
        Ok(())
    }

    /// Releases the active controller unconditionally (UI Force Release).
    pub async fn force_release_control(&self) -> Option<ControllerInfo> {
        let ts_ms = Self::now_ms();
        let (released, hw_tx) = {
            let mut st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let prev = st.lease.force_release();
            if let Some(prev_info) = &prev {
                let tx = Self::apply_restore_standby_locked(&mut st, ts_ms);
                Self::broadcast_locked(
                    &st,
                    &ServerMessage::ControlChanged {
                        ts_ms,
                        controller: None,
                        reason: ControlChangeReason::Released,
                    },
                );
                Self::push_console(
                    &mut st,
                    ConsoleCategory::System,
                    format!("Released Active Controller '{}'", prev_info.client_name),
                    ts_ms,
                );
                (prev, tx)
            } else {
                (None, None)
            }
        };
        if let Some(tx) = hw_tx {
            let _ = tx.send("RESTORE_STANDBY".to_string()).await;
        }
        released
    }
}
