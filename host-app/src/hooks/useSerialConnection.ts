import { useState, useEffect, useRef, useCallback } from "react";
import { useToast } from "@/contexts/ToastContext";
import { serialReceiver, ConnectionMode, BleDeviceInfo } from "../services/serialReceiver";
import { StorageKey } from "../types/enums";
import { enumCodec } from "../lib/storage";
import { useAsyncAction } from "./infra/useAsyncAction";
import { usePersistentState } from "./infra/usePersistentState";
import { usePlatform } from "./infra/usePlatform";
import { useI18n } from "./useI18n";

const MAX_SERIAL_LOGS = 300;

const CONNECTION_MODE_CODEC = enumCodec(
  Object.values(ConnectionMode),
  ConnectionMode.Serial
);

export function useSerialConnection() {
  const { t: tr } = useI18n();
  const { toast } = useToast();

  const { isIos } = usePlatform();

  const [persistedConnectionMode, setPersistedConnectionMode] = usePersistentState(
    StorageKey.ConnectionMode,
    CONNECTION_MODE_CODEC
  );
  const connectionMode = isIos ? ConnectionMode.Ble : persistedConnectionMode;

  useEffect(() => {
    if (isIos) {
      serialReceiver.setConnectionMode(ConnectionMode.Ble);
    }
  }, [isIos]);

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

  const [logs, setLogs] = useState<string[]>(() => [tr("logWelcome"), tr("logReady")]);

  const addLog = useCallback((msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    const entry = `[${timestamp}] ${msg}`;
    setLogs((prev) =>
      prev.length >= MAX_SERIAL_LOGS ? [...prev.slice(-(MAX_SERIAL_LOGS - 1)), entry] : [...prev, entry]
    );
  }, []);

  const setConnectionMode = useCallback(
    (mode: ConnectionMode) => {
      const targetMode = isIos ? ConnectionMode.Ble : mode;
      setPersistedConnectionMode(targetMode);
      serialReceiver.setConnectionMode(targetMode);
      setSelectedPort("");
    },
    [isIos, setPersistedConnectionMode]
  );

  const { run: runConnectionAction } = useAsyncAction(
    async (fn: () => Promise<void>) => {
      await fn();
    },
    {
      errorMessage: "Serial/BLE connection action failed:",
      onError: () => toast.error(tr("errorConnectionAction")),
    }
  );

  const scanPorts = useCallback(async () => {
    setIsScanning(true);
    if (connectionMode === ConnectionMode.Ble) {
      await runConnectionAction(async () => {
        try {
          addLog(tr("logScanningBle"));
          const available = await serialReceiver.listBleDevices();
          setBleDevices(available);
          const firstDevice = available[0];
          if (firstDevice) {
            setSelectedPort(firstDevice.id);
            addLog(`${tr("logDiscoveredBle")} ${available.length}`);
          } else {
            addLog(tr("logNoBleFound"));
          }
        } catch (e: unknown) {
          addLog(`${tr("logBleScanFailed")} ${String(e)}`);
          throw e;
        } finally {
          setIsScanning(false);
        }
      });
    } else {
      await runConnectionAction(async () => {
        try {
          addLog(tr("logScanningUsb"));
          const available = await serialReceiver.listPorts();
          setPorts(available);
          const firstPort = available[0];
          if (firstPort) {
            setSelectedPort(firstPort);
            addLog(`${tr("logDiscoveredUsb")} ${available.length}`);
          } else {
            addLog(tr("logNoUsbFound"));
          }
        } catch (e: unknown) {
          addLog(`${tr("logUsbScanFailed")} ${String(e)}`);
          throw e;
        } finally {
          setIsScanning(false);
        }
      });
    }
  }, [connectionMode, addLog, tr, runConnectionAction]);

  useEffect(() => {
    scanPorts();

    const setupListeners = async () => {
      const unlistenRx = await serialReceiver.onSerialRx((rawLine) => {
        setLastPingTime(Date.now());

        const isHeartbeat = rawLine.includes("listening") || rawLine.includes("heartbeat");
        if (showRawLogsRef.current) {
          addLog(`RX: ${rawLine}`);
        } else if (!isHeartbeat && (rawLine.startsWith("SYSTEM_MSG:") || rawLine.startsWith("ERROR:"))) {
          addLog(rawLine.replace("SYSTEM_MSG:", "").trim());
        }
      });

      const unlistenDisconnect = await serialReceiver.onDisconnected(() => {
        setIsConnected(false);
        addLog(tr("logReceiverDisconnected"));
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
  }, [scanPorts, addLog, tr]);

  const toggleConnection = useCallback(async () => {
    if (isConnected) {
      await runConnectionAction(async () => {
        try {
          await serialReceiver.disconnectPort();
          setIsConnected(false);
          setLastPingTime(null);
          addLog(connectionMode === ConnectionMode.Ble ? tr("logDisconnectedBle") : tr("logDisconnectedUsb"));
        } catch (e: unknown) {
          addLog(`${tr("logDisconnectError")} ${String(e)}`);
          throw e;
        }
      });
    } else {
      if (!selectedPort) {
        addLog(connectionMode === ConnectionMode.Ble ? tr("logSelectBleFirst") : tr("logSelectPortFirst"));
        return;
      }
      setIsConnecting(true);
      if (connectionMode === ConnectionMode.Ble) {
        const devName = bleDevices.find((d) => d.id === selectedPort)?.name || selectedPort;
        addLog(`${tr("logConnectingBle")} ${devName}...`);
        await runConnectionAction(async () => {
          try {
            const res = await serialReceiver.connectBleDevice(selectedPort, devName);
            setIsConnected(true);
            addLog(res || tr("logBleConnected"));
            await serialReceiver.listDevices();
          } catch (e: unknown) {
            addLog(`${tr("logBleConnectFailed")} ${String(e)}`);
            throw e;
          } finally {
            setIsConnecting(false);
          }
        });
      } else {
        addLog(`${tr("logOpeningPort")} ${selectedPort}...`);
        await runConnectionAction(async () => {
          try {
            const res = await serialReceiver.connectPort(selectedPort);
            setIsConnected(true);
            addLog(res || tr("logUsbConnected"));
            await serialReceiver.listDevices();
          } catch (e: unknown) {
            addLog(`${tr("logConnectFailed")} ${String(e)}`);
            throw e;
          } finally {
            setIsConnecting(false);
          }
        });
      }
    }
  }, [isConnected, connectionMode, selectedPort, bleDevices, addLog, tr, runConnectionAction]);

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
    toggleConnection,
  };
}
