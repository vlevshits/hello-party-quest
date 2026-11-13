import React, { createContext, useContext, useMemo } from "react";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useSerialConnection } from "@/hooks/useSerialConnection";
import { BleDeviceInfo, ConnectionMode } from "@/services/serialReceiver";

export interface ConnectionStateValue {
  isIos: boolean;
  connectionMode: ConnectionMode;
  ports: string[];
  bleDevices: BleDeviceInfo[];
  selectedPort: string;
  isConnected: boolean;
  isConnecting: boolean;
  isScanning: boolean;
  lastPingTime: number | null;
  logs: string[];
  showRawLogs: boolean;
}

export interface ConnectionActionsValue {
  setConnectionMode: (mode: ConnectionMode) => void;
  setSelectedPort: (port: string) => void;
  setShowRawLogs: (value: boolean) => void;
  scanPorts: () => Promise<void>;
  toggleConnection: () => Promise<void>;
  addLog: (msg: string) => void;
}

const ConnectionStateContext = createContext<ConnectionStateValue | null>(null);
const ConnectionActionsContext = createContext<ConnectionActionsValue | null>(null);

export function ConnectionProvider({ children }: { children: React.ReactNode }) {
  const connection = useSerialConnection();

  const setConnectionMode = useEventCallback((mode: ConnectionMode) => {
    connection.setConnectionMode(mode);
  });

  const setSelectedPort = useEventCallback((port: string) => {
    connection.setSelectedPort(port);
  });

  const setShowRawLogs = useEventCallback((value: boolean) => {
    connection.setShowRawLogs(value);
  });

  const scanPorts = useEventCallback(async () => {
    await connection.scanPorts();
  });

  const toggleConnection = useEventCallback(async () => {
    await connection.toggleConnection();
  });

  const addLog = useEventCallback((msg: string) => {
    connection.addLog(msg);
  });

  const stateValue = useMemo<ConnectionStateValue>(
    () => ({
      isIos: connection.isIos,
      connectionMode: connection.connectionMode,
      ports: connection.ports,
      bleDevices: connection.bleDevices,
      selectedPort: connection.selectedPort,
      isConnected: connection.isConnected,
      isConnecting: connection.isConnecting,
      isScanning: connection.isScanning,
      lastPingTime: connection.lastPingTime,
      logs: connection.logs,
      showRawLogs: connection.showRawLogs,
    }),
    [
      connection.isIos,
      connection.connectionMode,
      connection.ports,
      connection.bleDevices,
      connection.selectedPort,
      connection.isConnected,
      connection.isConnecting,
      connection.isScanning,
      connection.lastPingTime,
      connection.logs,
      connection.showRawLogs,
    ]
  );

  const actionsValue = useMemo<ConnectionActionsValue>(
    () => ({
      setConnectionMode,
      setSelectedPort,
      setShowRawLogs,
      scanPorts,
      toggleConnection,
      addLog,
    }),
    [
      setConnectionMode,
      setSelectedPort,
      setShowRawLogs,
      scanPorts,
      toggleConnection,
      addLog,
    ]
  );

  return (
    <ConnectionStateContext.Provider value={stateValue}>
      <ConnectionActionsContext.Provider value={actionsValue}>
        {children}
      </ConnectionActionsContext.Provider>
    </ConnectionStateContext.Provider>
  );
}

export function useConnectionState(): ConnectionStateValue {
  const ctx = useContext(ConnectionStateContext);
  if (!ctx) {
    throw new Error("useConnectionState must be used within a ConnectionProvider");
  }
  return ctx;
}

export function useConnectionActions(): ConnectionActionsValue {
  const ctx = useContext(ConnectionActionsContext);
  if (!ctx) {
    throw new Error("useConnectionActions must be used within a ConnectionProvider");
  }
  return ctx;
}
