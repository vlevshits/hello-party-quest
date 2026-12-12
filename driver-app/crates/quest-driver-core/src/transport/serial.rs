use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serialport::{available_ports, SerialPortType};
use tokio::sync::mpsc;

const SERIAL_BAUD: u32 = 115_200;
const SERIAL_READ_TIMEOUT: Duration = Duration::from_millis(100);
const AUTO_RESET_REQUERY_WINDOW: Duration = Duration::from_millis(1500);

/// Discovered serial port metadata for the GPUI picker.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SerialPortInfo {
    pub port_name: String,
    pub display_name: String,
    pub is_usb: bool,
}

/// Lists candidate USB serial ports on macOS (`/dev/cu.usb*`), Windows (`UsbPort` `COM*`),
/// and Linux (`/dev/ttyUSB*`, `/dev/ttyACM*`).
pub fn list_serial_ports(show_all_com_ports: bool) -> Vec<SerialPortInfo> {
    let Ok(ports) = available_ports() else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for port in ports {
        let name = port.port_name;
        let (is_usb, label) = match &port.port_type {
            SerialPortType::UsbPort(info) => {
                let prod = info.product.as_deref().unwrap_or("USB Serial");
                (true, format!("{name} ({prod})"))
            }
            _ => (false, name.clone()),
        };

        let include = {
            #[cfg(target_os = "macos")]
            {
                let is_cu = name.starts_with("/dev/cu.");
                let matches_usb_name =
                    name.contains("usbserial") || name.contains("usbmodem");
                is_cu && (matches_usb_name || (show_all_com_ports && !name.contains("Bluetooth")) || is_usb)
            }
            #[cfg(target_os = "windows")]
            {
                let is_com = name.to_ascii_uppercase().starts_with("COM");
                is_com && (is_usb || show_all_com_ports)
            }
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            {
                is_usb
                    || name.contains("ttyUSB")
                    || name.contains("ttyACM")
                    || show_all_com_ports
            }
        };

        if include {
            out.push(SerialPortInfo {
                port_name: name,
                display_name: label,
                is_usb,
            });
        }
    }
    out
}

/// Active `115200` 8N1 USB serial session backed by isolated reader/writer OS threads.
pub struct SerialSession {
    pub port_name: String,
    pub writer_tx: mpsc::Sender<String>,
    stop_flag: Arc<AtomicBool>,
    reader_thread: Option<JoinHandle<()>>,
    writer_thread: Option<JoinHandle<()>>,
}

impl SerialSession {
    /// Opens `port_name` at `115200` baud, spawns reader/writer OS threads, and queues `LIST_DEVICES`.
    pub fn open<FLine, FDrop>(
        port_name: &str,
        on_line: FLine,
        on_disconnect: FDrop,
    ) -> Result<Self, String>
    where
        FLine: Fn(String) + Send + Sync + 'static,
        FDrop: FnOnce(String) + Send + 'static,
    {
        let mut port_write = serialport::new(port_name, SERIAL_BAUD)
            .timeout(SERIAL_READ_TIMEOUT)
            .open()
            .map_err(|e| format!("Failed to open serial port '{port_name}': {e}"))?;

        let port_read = port_write
            .try_clone()
            .map_err(|e| format!("Failed to clone serial port '{port_name}': {e}"))?;

        let stop_flag = Arc::new(AtomicBool::new(false));
        let (writer_tx, mut writer_rx) = mpsc::channel::<String>(128);
        let requery_tx = writer_tx.clone();

        // Queue initial device list immediately after opening
        let _ = port_write.write_all(b"LIST_DEVICES\n");
        let _ = port_write.flush();

        let writer_stop = Arc::clone(&stop_flag);
        let writer_thread = std::thread::Builder::new()
            .name(format!("qh-serial-tx-{port_name}"))
            .spawn(move || {
                while !writer_stop.load(Ordering::SeqCst) {
                    let Some(line) = writer_rx.blocking_recv() else {
                        break;
                    };
                    if writer_stop.load(Ordering::SeqCst) {
                        break;
                    }
                    let payload = format!("{}\n", line.trim_end_matches(['\r', '\n']));
                    if port_write.write_all(payload.as_bytes()).is_err()
                        || port_write.flush().is_err()
                    {
                        break;
                    }
                }
            })
            .map_err(|e| format!("Failed to spawn serial writer thread: {e}"))?;

        let reader_stop = Arc::clone(&stop_flag);
        let opened_at = Instant::now();
        let port_label = port_name.to_string();
        let reader_thread = std::thread::Builder::new()
            .name(format!("qh-serial-rx-{port_name}"))
            .spawn(move || {
                let mut reader = BufReader::new(port_read);
                let mut line_buf = String::with_capacity(256);
                let mut reset_requeried = false;
                let mut disconnect_reason = "Serial port closed".to_string();

                while !reader_stop.load(Ordering::SeqCst) {
                    line_buf.clear();
                    match reader.read_line(&mut line_buf) {
                        Ok(0) => {
                            disconnect_reason = format!("Serial EOF on {port_label}");
                            break;
                        }
                        Ok(_) => {
                            let trimmed = line_buf.trim().to_string();
                            if !trimmed.is_empty() {
                                if !reset_requeried
                                    && opened_at.elapsed() <= AUTO_RESET_REQUERY_WINDOW
                                    && (trimmed.contains("BLE Initialized")
                                        || trimmed.contains("ESP-NOW Initialized"))
                                {
                                    reset_requeried = true;
                                    let _ = requery_tx.try_send("LIST_DEVICES".to_string());
                                }
                                on_line(trimmed);
                            }
                        }
                        Err(e) if e.kind() == ErrorKind::TimedOut => continue,
                        Err(e) => {
                            disconnect_reason = format!("Serial read error on {port_label}: {e}");
                            break;
                        }
                    }
                }

                if !reader_stop.swap(true, Ordering::SeqCst) {
                    on_disconnect(disconnect_reason);
                }
            })
            .map_err(|e| format!("Failed to spawn serial reader thread: {e}"))?;

        Ok(Self {
            port_name: port_name.to_string(),
            writer_tx,
            stop_flag,
            reader_thread: Some(reader_thread),
            writer_thread: Some(writer_thread),
        })
    }

    pub fn teardown(mut self) {
        self.stop_flag.store(true, Ordering::SeqCst);
        let _ = self.reader_thread.take();
        let _ = self.writer_thread.take();
    }
}

impl Drop for SerialSession {
    fn drop(&mut self) {
        self.stop_flag.store(true, Ordering::SeqCst);
    }
}
