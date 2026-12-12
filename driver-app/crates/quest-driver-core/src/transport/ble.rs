use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use btleplug::api::{
    Central, Characteristic, Manager as _, Peripheral as _, ScanFilter, WriteType,
};
use btleplug::platform::{Manager, Peripheral};
use futures_util::StreamExt;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use uuid::Uuid;

/// Nordic UART Service (NUS) UUIDs matching `firmware-receiver/src/ble_nus.cpp`.
pub const NUS_SERVICE_UUID: Uuid = Uuid::from_u128(0x6E400001_B5A3_F393_E0A9_E50E24DCCA9E);
pub const NUS_RX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400002_B5A3_F393_E0A9_E50E24DCCA9E);
pub const NUS_TX_CHAR_UUID: Uuid = Uuid::from_u128(0x6E400003_B5A3_F393_E0A9_E50E24DCCA9E);

const BLE_WRITE_CHUNK_BYTES: usize = 180;
const BLE_RX_BUFFER_CAP_BYTES: usize = 8_192;
const BLE_SCAN_DURATION: Duration = Duration::from_millis(2_000);
const BLE_POLL_INTERVAL: Duration = Duration::from_millis(1_500);

/// Discovered BLE Receiver Hub advertisement metadata.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct BleDeviceInfo {
    pub id: String,
    pub name: String,
    pub rssi: Option<i16>,
}

/// Scans for BLE peripherals advertising NUS or QuestHub/Receiver names (`2000 ms`).
pub async fn list_ble_devices() -> Result<Vec<BleDeviceInfo>, String> {
    let manager = Manager::new()
        .await
        .map_err(|e| format!("Failed to init BLE manager: {e}"))?;
    let adapters = manager
        .adapters()
        .await
        .map_err(|e| format!("Failed to get BLE adapters: {e}"))?;
    let Some(adapter) = adapters.into_iter().next() else {
        return Ok(Vec::new());
    };

    let _ = adapter.start_scan(ScanFilter::default()).await;
    tokio::time::sleep(BLE_SCAN_DURATION).await;

    let peripherals = adapter
        .peripherals()
        .await
        .map_err(|e| format!("Failed to list BLE peripherals: {e}"))?;
    let mut devices = Vec::new();

    for peripheral in peripherals {
        let Ok(Some(props)) = peripheral.properties().await else {
            continue;
        };
        let name = props
            .local_name
            .or(props.advertisement_name)
            .unwrap_or_default();
        let is_quest_hub = name.contains("QuestHub")
            || name.contains("PartyQuest")
            || name.contains("Receiver");
        let has_nus = props.services.contains(&NUS_SERVICE_UUID);
        let has_hint = !name.is_empty() && (name.contains("ESP32") || name.contains("UART"));

        if is_quest_hub || has_nus || has_hint {
            devices.push(BleDeviceInfo {
                id: peripheral.id().to_string(),
                name: if name.is_empty() {
                    "Unknown Device".to_string()
                } else {
                    name
                },
                rssi: props.rssi,
            });
        }
    }

    let _ = adapter.stop_scan().await;
    Ok(devices)
}

/// Active BLE NUS session implementing strict `GOT-004` teardown (`abort()` before `disconnect()`).
pub struct BleSession {
    pub device_id: String,
    pub display_name: String,
    pub peripheral: Peripheral,
    pub writer_tx: mpsc::Sender<String>,
    stop_flag: Arc<AtomicBool>,
    reader_handle: JoinHandle<()>,
    writer_handle: JoinHandle<()>,
}

impl BleSession {
    /// Connects to `device_id`, subscribes before spawning tasks, and queues `LIST_DEVICES`.
    pub async fn connect<FLine, FDrop>(
        device_id: &str,
        on_line: FLine,
        on_disconnect: FDrop,
    ) -> Result<Self, String>
    where
        FLine: Fn(String) + Send + Sync + 'static,
        FDrop: FnOnce(String) + Send + 'static,
    {
        let manager = Manager::new()
            .await
            .map_err(|e| format!("BLE manager error: {e}"))?;
        let adapters = manager
            .adapters()
            .await
            .map_err(|e| format!("BLE adapter error: {e}"))?;
        let adapter = adapters
            .into_iter()
            .next()
            .ok_or_else(|| "No Bluetooth adapters found".to_string())?;

        let mut peripherals = adapter
            .peripherals()
            .await
            .map_err(|e| format!("BLE peripherals error: {e}"))?;
        let mut found = peripherals
            .into_iter()
            .find(|p| p.id().to_string().eq_ignore_ascii_case(device_id));

        if found.is_none() {
            let _ = adapter.start_scan(ScanFilter::default()).await;
            tokio::time::sleep(Duration::from_millis(1500)).await;
            peripherals = adapter
                .peripherals()
                .await
                .map_err(|e| format!("BLE peripherals error: {e}"))?;
            found = peripherals
                .into_iter()
                .find(|p| p.id().to_string().eq_ignore_ascii_case(device_id));
            let _ = adapter.stop_scan().await;
        }

        let peripheral = found.ok_or_else(|| format!("BLE device '{device_id}' not found"))?;
        let display_name = peripheral
            .properties()
            .await
            .ok()
            .flatten()
            .and_then(|p| p.local_name.or(p.advertisement_name))
            .unwrap_or_else(|| "QuestHub-Receiver".to_string());

        peripheral
            .connect()
            .await
            .map_err(|e| format!("BLE connect failed: {e}"))?;
        peripheral
            .discover_services()
            .await
            .map_err(|e| format!("BLE service discovery failed: {e}"))?;

        let chars = peripheral.characteristics();
        let rx_char = chars
            .iter()
            .find(|c| c.uuid == NUS_RX_CHAR_UUID)
            .or_else(|| chars.iter().find(|c| c.uuid == NUS_SERVICE_UUID))
            .cloned()
            .ok_or_else(|| "Nordic UART RX characteristic not found".to_string())?;
        let tx_char = chars
            .iter()
            .find(|c| c.uuid == NUS_TX_CHAR_UUID)
            .cloned()
            .ok_or_else(|| "Nordic UART TX characteristic not found".to_string())?;

        // Subscribe and open notifications BEFORE spawning tasks or sending LIST_DEVICES
        peripheral
            .subscribe(&tx_char)
            .await
            .map_err(|e| format!("Failed to subscribe to BLE TX notifications: {e}"))?;
        let mut notifications = peripheral
            .notifications()
            .await
            .map_err(|e| format!("Failed to open BLE notification stream: {e}"))?;

        let stop_flag = Arc::new(AtomicBool::new(false));
        let (writer_tx, mut writer_rx) = mpsc::channel::<String>(128);

        let writer_stop = Arc::clone(&stop_flag);
        let writer_periph = peripheral.clone();
        let writer_char: Characteristic = rx_char;
        let writer_handle = tokio::spawn(async move {
            while !writer_stop.load(Ordering::SeqCst) {
                let Some(line) = writer_rx.recv().await else {
                    break;
                };
                if writer_stop.load(Ordering::SeqCst) {
                    break;
                }
                let payload = format!("{}\n", line.trim_end_matches(['\r', '\n']));
                let bytes = payload.as_bytes();
                for chunk in bytes.chunks(BLE_WRITE_CHUNK_BYTES) {
                    if writer_periph
                        .write(&writer_char, chunk, WriteType::WithoutResponse)
                        .await
                        .is_err()
                    {
                        break;
                    }
                    if bytes.len() > BLE_WRITE_CHUNK_BYTES {
                        tokio::time::sleep(Duration::from_millis(10)).await;
                    }
                }
            }
        });

        let reader_stop = Arc::clone(&stop_flag);
        let reader_periph = peripheral.clone();
        let id_owned = device_id.to_string();
        let reader_handle = tokio::spawn(async move {
            let mut byte_buf: Vec<u8> = Vec::with_capacity(256);
            let mut drop_reason = format!("BLE connection closed ({id_owned})");

            loop {
                if reader_stop.load(Ordering::SeqCst) {
                    break;
                }
                tokio::select! {
                    _ = tokio::time::sleep(BLE_POLL_INTERVAL) => {
                        if reader_stop.load(Ordering::SeqCst) {
                            break;
                        }
                        match reader_periph.is_connected().await {
                            Ok(true) => {}
                            Ok(false) => {
                                drop_reason = format!("BLE peripheral disconnected ({id_owned})");
                                break;
                            }
                            Err(e) => {
                                drop_reason = format!("BLE link check error ({id_owned}): {e}");
                                break;
                            }
                        }
                    }
                    maybe_data = notifications.next() => {
                        match maybe_data {
                            Some(data) => {
                                if reader_stop.load(Ordering::SeqCst) {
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
                                        on_line(line);
                                    }
                                }
                            }
                            None => {
                                drop_reason = format!("BLE notification stream ended ({id_owned})");
                                break;
                            }
                        }
                    }
                }
            }

            if !reader_stop.swap(true, Ordering::SeqCst) {
                on_disconnect(drop_reason);
            }
        });

        // Queue initial LIST_DEVICES right after subscription is live
        let _ = writer_tx.try_send("LIST_DEVICES".to_string());

        Ok(Self {
            device_id: device_id.to_string(),
            display_name,
            peripheral,
            writer_tx,
            stop_flag,
            reader_handle,
            writer_handle,
        })
    }

    /// Aborts reader/writer tasks BEFORE disconnecting the peripheral (`GOT-004`).
    pub async fn teardown(self) {
        self.stop_flag.store(true, Ordering::SeqCst);
        self.reader_handle.abort();
        self.writer_handle.abort();
        let _ = tokio::time::timeout(Duration::from_secs(2), self.peripheral.disconnect()).await;
    }
}
