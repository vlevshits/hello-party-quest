import { useState, useEffect, useRef, useCallback } from "react";
import { serialReceiver, ConnectionMode, BleDeviceInfo } from "../services/serialReceiver";

export function useSerialConnection() {
  const [connectionMode, setConnectionModeState] = useState<ConnectionMode>(() => {
    const saved = localStorage.getItem("quest_hub_connection_mode");
    return saved === "ble" ? "ble" : "serial";
  });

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
    setConnectionModeState(mode);
    serialReceiver.setConnectionMode(mode);
    localStorage.setItem("quest_hub_connection_mode", mode);
    setSelectedPort("");
  }, []);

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
