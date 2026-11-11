use btleplug::api::{
    Central, Characteristic, Manager as _, Peripheral as _, ScanFilter, WriteType,
};
use btleplug::platform::{Manager, Peripheral};
use futures::stream::StreamExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::serial::{handle_serial_line, AppState};

// Nordic UART Service (NUS) UUIDs
pub const NUS_SERVICE_UUID: Uuid = Uuid::from_u128(0x6E400001_B5A3_F393_E0A9_E50E24DCCA9E);
pub const NUS_RX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400002_B5A3_F393_E0A9_E50E24DCCA9E); // Host -> Device (Write)
pub const NUS_TX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400003_B5A3_F393_E0A9_E50E24DCCA9E); // Device -> Host (Notify)

const BLE_WRITE_CHUNK_BYTES: usize = 180;
const BLE_RX_BUFFER_CAP_BYTES: usize = 8192;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct BleDeviceInfo {
    pub id: String,
    pub name: String,
    pub rssi: Option<i16>,
}

pub struct BleSession {
    pub peripheral: Peripheral,
    pub rx_char: Characteristic,
    pub stop_flag: Arc<AtomicBool>,
    pub task_handle: tokio::task::JoinHandle<()>,
}

#[derive(Default)]
pub struct BleState {
    pub session: Arc<Mutex<Option<BleSession>>>,
}

#[tauri::command]
pub async fn list_ble_devices() -> Result<Vec<BleDeviceInfo>, String> {
    let manager = Manager::new()
        .await
        .map_err(|e| format!("Failed to init BLE manager: {e}"))?;
    let adapters = manager
        .adapters()
        .await
        .map_err(|e| format!("Failed to get BLE adapters: {e}"))?;
    let Some(adapter) = adapters.into_iter().next() else {
        return Ok(vec![]);
    };

    let _ = adapter.start_scan(ScanFilter::default()).await;
    tokio::time::sleep(Duration::from_millis(2000)).await;

    let peripherals = adapter
        .peripherals()
        .await
        .map_err(|e| format!("Failed to get peripherals: {e}"))?;
    let mut devices = Vec::new();

    for peripheral in peripherals {
        let properties = match peripheral.properties().await {
            Ok(Some(props)) => props,
            _ => continue,
        };

        let name = properties
            .local_name
            .or(properties.advertisement_name)
            .unwrap_or_default();
        let id = peripheral.id().to_string();
        let rssi = properties.rssi;

        let is_quest_hub =
            name.contains("QuestHub") || name.contains("PartyQuest") || name.contains("Receiver");
        let has_nus_service = properties.services.contains(&NUS_SERVICE_UUID);

        if is_quest_hub
            || has_nus_service
            || (!name.is_empty() && (name.contains("ESP32") || name.contains("UART")))
        {
            devices.push(BleDeviceInfo {
                id,
                name: if name.is_empty() {
                    "Unknown Device".to_string()
                } else {
                    name
                },
                rssi,
            });
        }
    }

    let _ = adapter.stop_scan().await;
    Ok(devices)
}

#[tauri::command]
pub async fn connect_ble_device(
    app_handle: AppHandle,
    state: State<'_, AppState>,
    ble_state: State<'_, BleState>,
    device_id: String,
) -> Result<String, String> {
    // Abort and cleanly disconnect any existing BLE session before reconnecting
    let previous_session = {
        let mut session_guard = ble_state.session.lock().await;
        session_guard.take()
    };
    if let Some(prev) = previous_session {
        prev.stop_flag.store(true, Ordering::SeqCst);
        prev.task_handle.abort();
        let _ = prev.peripheral.disconnect().await;
    }

    // Also close any active USB serial session without panicking on poisoned mutex
    {
        let mut port_guard = state.port.lock().unwrap_or_else(|e| e.into_inner());
        *port_guard = None;
    }

    let manager = Manager::new()
        .await
        .map_err(|e| format!("BLE Manager error: {e}"))?;
    let adapters = manager
        .adapters()
        .await
        .map_err(|e| format!("BLE Adapter error: {e}"))?;
    let adapter = adapters
        .into_iter()
        .next()
        .ok_or("No Bluetooth adapters found")?;

    let mut peripherals = adapter
        .peripherals()
        .await
        .map_err(|e| format!("BLE error: {e}"))?;
    let mut peripheral = peripherals
        .into_iter()
        .find(|p| p.id().to_string().eq_ignore_ascii_case(&device_id));

    if peripheral.is_none() {
        let _ = adapter.start_scan(ScanFilter::default()).await;
        tokio::time::sleep(Duration::from_millis(1500)).await;
        peripherals = adapter
            .peripherals()
            .await
            .map_err(|e| format!("BLE error: {e}"))?;
        peripheral = peripherals
            .into_iter()
            .find(|p| p.id().to_string().eq_ignore_ascii_case(&device_id));
        let _ = adapter.stop_scan().await;
    }

    let peripheral = peripheral.ok_or_else(|| format!("Device {device_id} not found"))?;

    peripheral
        .connect()
        .await
        .map_err(|e| format!("Connection failed: {e}"))?;
    peripheral
        .discover_services()
        .await
        .map_err(|e| format!("Service discovery failed: {e}"))?;

    let characteristics = peripheral.characteristics();

    let rx_char = characteristics
        .iter()
        .find(|c| c.uuid == NUS_RX_CHAR_UUID)
        .or_else(|| characteristics.iter().find(|c| c.uuid == NUS_SERVICE_UUID))
        .cloned()
        .ok_or("Nordic UART RX characteristic not found on BLE device")?;

    let tx_char = characteristics
        .iter()
        .find(|c| c.uuid == NUS_TX_CHAR_UUID)
        .cloned()
        .ok_or("Nordic UART TX characteristic not found on BLE device")?;

    // Subscribe and open notification stream BEFORE spawning reader or returning to JS,
    // ensuring immediate commands like LIST_DEVICES never miss notifications.
    peripheral
        .subscribe(&tx_char)
        .await
        .map_err(|e| format!("Failed to subscribe to BLE notifications: {e}"))?;

    let mut notification_stream = peripheral
        .notifications()
        .await
        .map_err(|e| format!("Failed to open BLE notification stream: {e}"))?;

    let session_stop_flag = Arc::new(AtomicBool::new(false));
    let reader_stop_flag = session_stop_flag.clone();
    let peripheral_clone = peripheral.clone();
    let app_handle_clone = app_handle.clone();
    let ble_session_clone = ble_state.session.clone();

    let mut session_guard = ble_state.session.lock().await;

    let task_handle = tokio::spawn(async move {
        let mut byte_buf: Vec<u8> = Vec::with_capacity(256);

        loop {
            if reader_stop_flag.load(Ordering::SeqCst) {
                break;
            }

            tokio::select! {
                _ = tokio::time::sleep(Duration::from_millis(1500)) => {
                    if reader_stop_flag.load(Ordering::SeqCst) {
                        break;
                    }
                    match peripheral_clone.is_connected().await {
                        Ok(true) => {}
                        _ => break,
                    }
                }
                maybe_data = notification_stream.next() => {
                    match maybe_data {
                        Some(data) => {
                            if reader_stop_flag.load(Ordering::SeqCst) {
                                break;
                            }

                            byte_buf.extend_from_slice(&data.value);
                            if byte_buf.len() > BLE_RX_BUFFER_CAP_BYTES {
                                byte_buf.clear();
                                continue;
                            }

                            while let Some(pos) = byte_buf.iter().position(|&b| b == b'\n') {
                                let line_bytes: Vec<u8> = byte_buf.drain(..=pos).collect();
                                let line = String::from_utf8_lossy(&line_bytes).trim().to_string();
                                if !line.is_empty() {
                                    let _ = app_handle_clone.emit("serial-rx", line.clone());
                                    handle_serial_line(&line, &app_handle_clone);
                                }
                            }
                        }
                        None => break,
                    }
                }
            }
        }

        let was_stopped = reader_stop_flag.swap(true, Ordering::SeqCst);
        if !was_stopped {
            let is_current_session = {
                let mut guard = ble_session_clone.lock().await;
                if guard
                    .as_ref()
                    .is_some_and(|s| Arc::ptr_eq(&s.stop_flag, &reader_stop_flag))
                {
                    *guard = None;
                    true
                } else {
                    false
                }
            };
            if is_current_session {
                let _ = app_handle_clone.emit("serial-disconnected", ());
            }
        }
    });

    *session_guard = Some(BleSession {
        peripheral,
        rx_char,
        stop_flag: session_stop_flag,
        task_handle,
    });
    drop(session_guard);

    Ok(format!("Connected to BLE device {device_id}"))
}

#[tauri::command]
pub async fn disconnect_ble_device(
    app_handle: AppHandle,
    ble_state: State<'_, BleState>,
) -> Result<String, String> {
    let session = {
        let mut session_guard = ble_state.session.lock().await;
        session_guard.take()
    };

    if let Some(s) = session {
        s.stop_flag.store(true, Ordering::SeqCst);
        s.task_handle.abort();
        let _ = s.peripheral.disconnect().await;
    }

    let _ = app_handle.emit("serial-disconnected", ());
    Ok("BLE Device Disconnected".to_string())
}

#[tauri::command]
pub async fn send_ble_cmd(ble_state: State<'_, BleState>, cmd: String) -> Result<String, String> {
    let session_guard = ble_state.session.lock().await;
    if let Some(ref session) = *session_guard {
        let formatted = if cmd.ends_with('\n') {
            cmd
        } else {
            format!("{cmd}\n")
        };
        for chunk in formatted.as_bytes().chunks(BLE_WRITE_CHUNK_BYTES) {
            session
                .peripheral
                .write(&session.rx_char, chunk, WriteType::WithoutResponse)
                .await
                .map_err(|e| format!("BLE write error: {e}"))?;
        }

        Ok("BLE command sent".to_string())
    } else {
        Err("BLE device is not connected".to_string())
    }
}
