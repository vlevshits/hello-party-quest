use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;
use btleplug::api::{
    Central, Manager as _, Peripheral as _, ScanFilter, Characteristic
};
use btleplug::platform::{Manager, Peripheral};
use uuid::Uuid;
use futures::stream::StreamExt;

use crate::serial::{AppState, handle_serial_line};

// Nordic UART Service (NUS) UUIDs
pub const NUS_SERVICE_UUID: Uuid = Uuid::from_u128(0x6E400001_B5A3_F393_E0A9_E50E24DCCA9E);
pub const NUS_RX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400002_B5A3_F393_E0A9_E50E24DCCA9E); // Host -> Device (Write)
pub const NUS_TX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400003_B5A3_F393_E0A9_E50E24DCCA9E); // Device -> Host (Notify)

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct BleDeviceInfo {
    pub id: String,
    pub name: String,
    pub rssi: Option<i16>,
}

pub struct BleSession {
    pub peripheral: Peripheral,
    pub rx_char: Characteristic,
    pub task_handle: tokio::task::JoinHandle<()>,
}

#[derive(Default)]
pub struct BleState {
    pub session: Arc<Mutex<Option<BleSession>>>,
}

#[tauri::command]
pub async fn list_ble_devices() -> Result<Vec<BleDeviceInfo>, String> {
    let manager = Manager::new().await.map_err(|e| format!("Failed to init BLE manager: {}", e))?;
        let adapters = manager.adapters().await.map_err(|e| format!("Failed to get BLE adapters: {}", e))?;
        let adapter = match adapters.into_iter().next() {
            Some(a) => a,
            None => return Ok(vec![]),
        };

        let _ = adapter.start_scan(ScanFilter::default()).await;
        tokio::time::sleep(Duration::from_millis(2000)).await;

        let peripherals = adapter.peripherals().await.map_err(|e| format!("Failed to get peripherals: {}", e))?;
        let mut devices = Vec::new();

        for peripheral in peripherals {
            let properties = match peripheral.properties().await {
                Ok(Some(props)) => props,
                _ => continue,
            };

            let name = properties.local_name.unwrap_or_default();
            let id = peripheral.id().to_string();
            let rssi = properties.rssi;

            let is_quest_hub = name.contains("QuestHub") || name.contains("PartyQuest") || name.contains("Receiver");
            let has_nus_service = properties.services.contains(&NUS_SERVICE_UUID);

            if is_quest_hub || has_nus_service || (!name.is_empty() && (name.contains("ESP32") || name.contains("UART"))) {
                devices.push(BleDeviceInfo {
                    id,
                    name: if name.is_empty() { "Unknown Device".to_string() } else { name },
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
    // Disconnect existing BLE session if any
        {
            let mut session_guard = ble_state.session.lock().await;
            if let Some(s) = session_guard.take() {
                s.task_handle.abort();
                let p = s.peripheral;
                tokio::spawn(async move {
                    let _ = p.disconnect().await;
                });
            }
        }

        // Also disconnect serial port if open
        {
            let mut port_guard = state.port.lock().unwrap();
            if port_guard.is_some() {
                *port_guard = None;
            }
        }

        let manager = Manager::new().await.map_err(|e| format!("BLE Manager error: {}", e))?;
        let adapters = manager.adapters().await.map_err(|e| format!("BLE Adapter error: {}", e))?;
        let adapter = adapters.into_iter().next().ok_or("No Bluetooth adapters found")?;

        let mut peripherals = adapter.peripherals().await.map_err(|e| format!("BLE error: {}", e))?;
        let mut peripheral = peripherals
            .into_iter()
            .find(|p| p.id().to_string().eq_ignore_ascii_case(&device_id));

        if peripheral.is_none() {
            let _ = adapter.start_scan(ScanFilter::default()).await;
            tokio::time::sleep(Duration::from_millis(1500)).await;
            peripherals = adapter.peripherals().await.map_err(|e| format!("BLE error: {}", e))?;
            peripheral = peripherals
                .into_iter()
                .find(|p| p.id().to_string().eq_ignore_ascii_case(&device_id));
            let _ = adapter.stop_scan().await;
        }

        let peripheral = peripheral.ok_or_else(|| format!("Device {} not found", device_id))?;

        peripheral.connect().await.map_err(|e| format!("Connection failed: {}", e))?;
        peripheral.discover_services().await.map_err(|e| format!("Service discovery failed: {}", e))?;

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
            .cloned();

        let peripheral_clone = peripheral.clone();
        let app_handle_clone = app_handle.clone();
        let ble_session_clone = ble_state.session.clone();

        let task_handle = tokio::spawn(async move {
            if let Some(ref tx) = tx_char {
                let _ = peripheral_clone.subscribe(tx).await;
            }

            let mut notification_stream = match peripheral_clone.notifications().await {
                Ok(stream) => stream,
                Err(_) => return,
            };

            let mut buffer = String::new();

            loop {
                tokio::select! {
                    _ = tokio::time::sleep(Duration::from_millis(1500)) => {
                        if let Ok(connected) = peripheral_clone.is_connected().await {
                            if !connected {
                                break;
                            }
                        } else {
                            break;
                        }
                    }
                    maybe_data = notification_stream.next() => {
                        match maybe_data {
                            Some(data) => {
                                {
                                    let guard = ble_session_clone.lock().await;
                                    if guard.is_none() {
                                        break;
                                    }
                                }

                                if let Ok(text) = String::from_utf8(data.value) {
                                    buffer.push_str(&text);

                                    while let Some(pos) = buffer.find('\n') {
                                        let line = buffer[..pos].trim().to_string();
                                        buffer = buffer[pos + 1..].to_string();

                                        if !line.is_empty() {
                                            let _ = app_handle_clone.emit("serial-rx", line.clone());
                                            handle_serial_line(&line, &app_handle_clone);
                                        }
                                    }
                                }
                            }
                            None => break,
                        }
                    }
                }
            }

            let _ = app_handle_clone.emit("serial-disconnected", ());
            let mut guard = ble_session_clone.lock().await;
            *guard = None;
        });

        {
            let mut session_guard = ble_state.session.lock().await;
            *session_guard = Some(BleSession {
                peripheral: peripheral.clone(),
                rx_char,
                task_handle,
            });
        }

        Ok(format!("Connected to BLE device {}", device_id))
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
        s.task_handle.abort();
        let p = s.peripheral;
        tokio::spawn(async move {
            let _ = p.disconnect().await;
        });
    }

    let _ = app_handle.emit("serial-disconnected", ());
    Ok("BLE Device Disconnected".to_string())
}

#[tauri::command]
pub async fn send_ble_cmd(ble_state: State<'_, BleState>, cmd: String) -> Result<String, String> {
    use btleplug::api::{Peripheral as _, WriteType};
    let session_guard = ble_state.session.lock().await;
    if let Some(ref session) = *session_guard {
        let formatted = if cmd.ends_with('\n') { cmd } else { format!("{}\n", cmd) };
        session
            .peripheral
            .write(&session.rx_char, formatted.as_bytes(), WriteType::WithoutResponse)
            .await
            .map_err(|e| format!("BLE write error: {}", e))?;

        Ok("BLE command sent".to_string())
    } else {
        Err("BLE device is not connected".to_string())
    }
}
