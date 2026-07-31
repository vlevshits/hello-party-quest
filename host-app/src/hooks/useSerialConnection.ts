import { useState, useEffect, useRef, useCallback } from "react";
import { serialReceiver } from "../services/serialReceiver";

export function useSerialConnection() {
  const [ports, setPorts] = useState<string[]>([]);
  const [selectedPort, setSelectedPort] = useState<string>("");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);

  const [lastPingTime, setLastPingTime] = useState<number | null>(null);
  const [showRawLogs, setShowRawLogs] = useState<boolean>(false);

  const showRawLogsRef = useRef(showRawLogs);
  useEffect(() => {
    showRawLogsRef.current = showRawLogs;
  }, [showRawLogs]);

  const [logs, setLogs] = useState<string[]>([
    "System: Welcome to Hello Party Quest.",
    "System: Ready to scan serial ports."
  ]);

  const addLog = useCallback((msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
  }, []);

  const scanPorts = useCallback(async () => {
    try {
      addLog("Scanning active USB serial devices...");
      const available = await serialReceiver.listPorts();
      setPorts(available);
      if (available.length > 0) {
        setSelectedPort(available[0]);
        addLog(`Discovered ${available.length} potential receiver(s).`);
      } else {
        addLog("No active USB serial bridges detected. Ensure dongle is plugged in.");
      }
    } catch (e: any) {
      addLog(`Scan failed: ${e.toString()}`);
    }
  }, [addLog]);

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
        addLog("Error: Serial dongle disconnected from macOS Host.");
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
        addLog("Disconnected from serial port.");
      } catch (e: any) {
        addLog(`Disconnect error: ${e.toString()}`);
      }
    } else {
      if (!selectedPort) {
        addLog("Please select a valid port first.");
        return;
      }
      setIsConnecting(true);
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
  }, [isConnected, selectedPort, addLog]);

  return {
    ports,
    selectedPort,
    setSelectedPort,
    isConnected,
    setIsConnected,
    isConnecting,
    setIsConnecting,
    logs,
    addLog,
    lastPingTime,
    showRawLogs,
    setShowRawLogs,
    scanPorts,
    toggleConnection
  };
}
