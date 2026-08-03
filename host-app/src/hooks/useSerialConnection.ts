import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver, ConnectionMode, BleDeviceInfo } from "../services/serialReceiver";

const isIosDevice = () => {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || isTouchMac;
};

export function useSerialConnection() {
  const [isIos, setIsIos] = useState<boolean>(isIosDevice());

  const [connectionMode, setConnectionModeState] = useState<ConnectionMode>(() => {
    if (isIosDevice()) return "ble";
    const saved = localStorage.getItem("quest_hub_connection_mode");
    return saved === "ble" ? "ble" : "serial";
  });

  useEffect(() => {
    invoke<boolean>("is_ios")
      .then((ios) => {
        if (ios) {
          setIsIos(true);
          setConnectionModeState("ble");
          serialReceiver.setConnectionMode("ble");
        }
      })
      .catch(() => {});
  }, []);

  const [ports, setPorts] = useState<string[]>([]);
  const [bleDevices, setBleDevices] = useState<BleDeviceInfo[]>([]);
  const [selectedPort, setSelectedPort] = useState<string>("");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  const [lastPingTime, setLastPingTime] = useState<number | null>(null);
  const [showRawLogs, setShowRawLogs] = useState<boolean>(false);

  const showRawLogsRef = useRef(showRawLogs);
  useEffect(() => {
    showRawLogsRef.current = showRawLogs;
  }, [showRawLogs]);

  const [logs, setLogs] = useState<string[]>([
    "System: Welcome to Hello Party Quest.",
    "System: Ready for receiver connection."
  ]);

  const addLog = useCallback((msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
  }, []);

  const setConnectionMode = useCallback((mode: ConnectionMode) => {
    const targetMode = isIos ? "ble" : mode;
    setConnectionModeState(targetMode);
    serialReceiver.setConnectionMode(targetMode);
    localStorage.setItem("quest_hub_connection_mode", targetMode);
    setSelectedPort("");
  }, [isIos]);

  const scanPorts = useCallback(async () => {
    setIsScanning(true);
    if (connectionMode === "ble") {
      try {
        addLog("Scanning for Bluetooth LE receivers (QuestHub / PartyQuest / NUS)...");
        const available = await serialReceiver.listBleDevices();
        setBleDevices(available);
        if (available.length > 0) {
          setSelectedPort(available[0].id);
          addLog(`Discovered ${available.length} BLE receiver(s).`);
        } else {
          addLog("No BLE receivers found nearby. Ensure Bluetooth is ON and device is powered.");
        }
      } catch (e: any) {
        addLog(`BLE Scan failed: ${e.toString()}`);
      } finally {
        setIsScanning(false);
      }
    } else {
      try {
        addLog("Scanning active USB serial devices...");
        const available = await serialReceiver.listPorts();
        setPorts(available);
        if (available.length > 0) {
          setSelectedPort(available[0]);
          addLog(`Discovered ${available.length} potential serial receiver(s).`);
        } else {
          addLog("No active USB serial bridges detected. Ensure dongle is plugged in.");
        }
      } catch (e: any) {
        addLog(`Serial scan failed: ${e.toString()}`);
      } finally {
        setIsScanning(false);
      }
    }
  }, [connectionMode, addLog]);

  useEffect(() => {
    scanPorts();

    const setupListeners = async () => {
      const unlistenRx = await serialReceiver.onSerialRx((rawLine) => {
        setLastPingTime(Date.now());

        const isHeartbeat = rawLine.includes("listening") || rawLine.includes("heartbeat");
        if (showRawLogsRef.current) {
          addLog(`RX: ${rawLine}`);
        } else if (!isHeartbeat && (rawLine.startsWith("SYSTEM_MSG:") || rawLine.startsWith("ERROR:"))) {
          addLog(`System: ${rawLine.replace("SYSTEM_MSG:", "")}`);
        }
      });

      const unlistenDisconnect = await serialReceiver.onDisconnected(() => {
        setIsConnected(false);
        addLog("Error: Receiver disconnected from macOS/Windows Host.");
      });

      return () => {
        unlistenRx();
        unlistenDisconnect();
      };
    };

    const unsubscribe = setupListeners();
    return () => {
      unsubscribe.then((unsub) => unsub());
    };
  }, [scanPorts, addLog]);

  const toggleConnection = useCallback(async () => {
    if (isConnected) {
      try {
        await serialReceiver.disconnectPort();
        setIsConnected(false);
        setLastPingTime(null);
        addLog(`Disconnected from ${connectionMode === "ble" ? "BLE Device" : "Serial Port"}.`);
      } catch (e: any) {
        addLog(`Disconnect error: ${e.toString()}`);
      }
    } else {
      if (!selectedPort) {
        addLog(`Please select a valid ${connectionMode === "ble" ? "BLE device" : "port"} first.`);
        return;
      }
      setIsConnecting(true);
      if (connectionMode === "ble") {
        const devName = bleDevices.find((d) => d.id === selectedPort)?.name || selectedPort;
        addLog(`Connecting to BLE device ${devName}...`);
        try {
          const res = await serialReceiver.connectBleDevice(selectedPort, devName);
          setIsConnected(true);
          addLog(res);
          await serialReceiver.listDevices();
        } catch (e: any) {
          addLog(`BLE Connection failed: ${e.toString()}`);
        } finally {
          setIsConnecting(false);
        }
      } else {
        addLog(`Opening port ${selectedPort} at 115200 baud...`);
        try {
          const res = await serialReceiver.connectPort(selectedPort);
          setIsConnected(true);
          addLog(res);
          await serialReceiver.listDevices();
        } catch (e: any) {
          addLog(`Connection failed: ${e.toString()}`);
        } finally {
          setIsConnecting(false);
        }
      }
    }
  }, [isConnected, connectionMode, selectedPort, bleDevices, addLog]);

  return {
    isIos,
    connectionMode,
    setConnectionMode,
    ports,
    bleDevices,
    selectedPort,
    setSelectedPort,
    isConnected,
    setIsConnected,
    isConnecting,
    setIsConnecting,
    isScanning,
    logs,
    addLog,
    lastPingTime,
    showRawLogs,
    setShowRawLogs,
    scanPorts,
    toggleConnection
  };
}
