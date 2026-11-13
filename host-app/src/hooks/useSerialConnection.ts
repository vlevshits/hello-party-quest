import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver, ConnectionMode, BleDeviceInfo, isTauriRuntime } from "../services/serialReceiver";
import { StorageKey } from "../types/enums";
import { enumCodec } from "../lib/storage";
import { usePersistentState } from "./infra/usePersistentState";
import { getCurrentLanguage, getTranslation, TranslateFn, TranslationKey } from "./useI18n";

const MAX_SERIAL_LOGS = 300;

const isIosDevice = () => {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || isTouchMac;
};

const CONNECTION_MODE_CODEC = enumCodec(
  Object.values(ConnectionMode),
  ConnectionMode.Serial
);

export function useSerialConnection(tProp?: TranslateFn) {
  const tr = useCallback(
    (key: TranslationKey): string => (tProp ? tProp(key) : getTranslation(getCurrentLanguage(), key)),
    [tProp]
  );

  const [isIos, setIsIos] = useState<boolean>(isIosDevice());

  const [persistedConnectionMode, setPersistedConnectionMode] = usePersistentState(
    StorageKey.ConnectionMode,
    CONNECTION_MODE_CODEC
  );
  const connectionMode = isIos ? ConnectionMode.Ble : persistedConnectionMode;

  useEffect(() => {
    if (!isTauriRuntime()) return;
    invoke<boolean>("is_ios")
      .then((ios) => {
        if (ios) {
          setIsIos(true);
          serialReceiver.setConnectionMode(ConnectionMode.Ble);
        }
      })
      .catch(() => { });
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

  const [logs, setLogs] = useState<string[]>(() => {
    const lang = getCurrentLanguage();
    return [getTranslation(lang, "logWelcome"), getTranslation(lang, "logReady")];
  });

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

  const scanPorts = useCallback(async () => {
    setIsScanning(true);
    if (connectionMode === ConnectionMode.Ble) {
      try {
        addLog(tr("logScanningBle"));
        const available = await serialReceiver.listBleDevices();
        setBleDevices(available);
        if (available.length > 0) {
          setSelectedPort(available[0].id);
          addLog(`${tr("logDiscoveredBle")} ${available.length}`);
        } else {
          addLog(tr("logNoBleFound"));
        }
      } catch (e: unknown) {
        addLog(`${tr("logBleScanFailed")} ${String(e)}`);
      } finally {
        setIsScanning(false);
      }
    } else {
      try {
        addLog(tr("logScanningUsb"));
        const available = await serialReceiver.listPorts();
        setPorts(available);
        if (available.length > 0) {
          setSelectedPort(available[0]);
          addLog(`${tr("logDiscoveredUsb")} ${available.length}`);
        } else {
          addLog(tr("logNoUsbFound"));
        }
      } catch (e: unknown) {
        addLog(`${tr("logUsbScanFailed")} ${String(e)}`);
      } finally {
        setIsScanning(false);
      }
    }
  }, [connectionMode, addLog, tr]);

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
      try {
        await serialReceiver.disconnectPort();
        setIsConnected(false);
        setLastPingTime(null);
        addLog(connectionMode === ConnectionMode.Ble ? tr("logDisconnectedBle") : tr("logDisconnectedUsb"));
      } catch (e: unknown) {
        addLog(`${tr("logDisconnectError")} ${String(e)}`);
      }
    } else {
      if (!selectedPort) {
        addLog(connectionMode === ConnectionMode.Ble ? tr("logSelectBleFirst") : tr("logSelectPortFirst"));
        return;
      }
      setIsConnecting(true);
      if (connectionMode === ConnectionMode.Ble) {
        const devName = bleDevices.find((d) => d.id === selectedPort)?.name || selectedPort;
        addLog(`${tr("logConnectingBle")} ${devName}...`);
        try {
          const res = await serialReceiver.connectBleDevice(selectedPort, devName);
          setIsConnected(true);
          addLog(res || tr("logBleConnected"));
          await serialReceiver.listDevices();
        } catch (e: unknown) {
          addLog(`${tr("logBleConnectFailed")} ${String(e)}`);
        } finally {
          setIsConnecting(false);
        }
      } else {
        addLog(`${tr("logOpeningPort")} ${selectedPort}...`);
        try {
          const res = await serialReceiver.connectPort(selectedPort);
          setIsConnected(true);
          addLog(res || tr("logUsbConnected"));
          await serialReceiver.listDevices();
        } catch (e: unknown) {
          addLog(`${tr("logConnectFailed")} ${String(e)}`);
        } finally {
          setIsConnecting(false);
        }
      }
    }
  }, [isConnected, connectionMode, selectedPort, bleDevices, addLog, tr]);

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
