import { useState, useEffect } from "react";
import { RefreshCw, Unlink, Link, Tv, FlaskConical, Bluetooth, Cpu } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "../ui/button/button";
import { Select } from "../ui/input/select";
import { StatusBadge } from "../ui/display/status-badge";
import { Language } from "../../hooks/useI18n";
import { ConnectionMode, BleDeviceInfo } from "../../services/serialReceiver";

interface SidebarPortSectionProps {
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  ports: string[];
  bleDevices: BleDeviceInfo[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime: number | null;
  language: Language;
  t: (key: any) => string;
  isTestMode: boolean;
  setIsTestMode: (val: boolean) => void;
}

export function SidebarPortSection({
  connectionMode,
  setConnectionMode,
  ports,
  bleDevices,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  toggleConnection,
  scanPorts,
  lastPingTime,
  language,
  t,
  isTestMode,
  setIsTestMode,
}: SidebarPortSectionProps) {
  const [secondsSinceLastPing, setSecondsSinceLastPing] = useState<number | null>(null);

  useEffect(() => {
    if (lastPingTime === null) {
      setSecondsSinceLastPing(null);
      return;
    }
    const interval = setInterval(() => {
      setSecondsSinceLastPing(Math.round((Date.now() - lastPingTime) / 1000));
    }, 1000);
    setSecondsSinceLastPing(Math.round((Date.now() - lastPingTime) / 1000));
    return () => clearInterval(interval);
  }, [lastPingTime]);

  const handleOpenProjector = async () => {
    try {
      await invoke("open_projector_window");
    } catch (e) {
      console.error("Failed to open projector window:", e);
    }
  };

  const getBadgeLabel = () => {
    if (!isConnected) return t("inactive");
    const base = `${t("receiverConnected")} (${connectionMode === "ble" ? "BLE" : "USB"})`;
    if (secondsSinceLastPing !== null) {
      const agoText = language === "ru" ? "назад" : "ago";
      return (
        <div className="flex flex-col items-center leading-tight py-0.5">
          <span>{base}</span>
          <span className="text-[9.5px] opacity-75 font-mono normal-case tracking-normal font-normal mt-0.5">
            {secondsSinceLastPing}s {agoText}
          </span>
        </div>
      );
    }
    return base;
  };

  const selectOptions = connectionMode === "ble"
    ? bleDevices.length === 0
      ? [{ value: "", label: t("noBleDevicesFound") }]
      : bleDevices.map((d) => ({
          value: d.id,
          label: `${d.name} ${d.rssi ? `(${d.rssi} dBm)` : ""}`,
        }))
    : ports.length === 0
      ? [{ value: "", label: t("noPortsFound") }]
      : ports.map((p) => ({ value: p, label: p }));

  return (
    <div className="flex flex-col gap-2.5">
      {/* Mode Selector Tabs (USB Serial vs Bluetooth LE) */}
      <div className="flex bg-zinc-900/80 p-1 rounded-xl border border-zinc-800/80 gap-1">
        <button
          type="button"
          disabled={isConnected}
          onClick={() => setConnectionMode("serial")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
            connectionMode === "serial"
              ? "bg-zinc-800 text-sky-400 shadow-sm border border-sky-500/30"
              : "text-zinc-400 hover:text-zinc-200"
          } ${isConnected ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>{t("usbSerial")}</span>
        </button>
        <button
          type="button"
          disabled={isConnected}
          onClick={() => setConnectionMode("ble")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
            connectionMode === "ble"
              ? "bg-zinc-800 text-blue-400 shadow-sm border border-blue-500/30"
              : "text-zinc-400 hover:text-zinc-200"
          } ${isConnected ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
        >
          <Bluetooth className="w-3.5 h-3.5" />
          <span>{t("bluetoothLe")}</span>
        </button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
          {connectionMode === "ble" ? t("bleReceiverDevice") : t("usbReceiverPort")}
        </span>
        <button
          type="button"
          onClick={scanPorts}
          disabled={isConnecting || isConnected}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
          title={connectionMode === "ble" ? t("scanBleDevices") : t("rescanUsbPorts")}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isConnecting ? "animate-spin" : ""}`} />
        </button>
      </div>

      <Select
        value={selectedPort}
        onChange={(e) => setSelectedPort(e.target.value)}
        disabled={isConnected || isConnecting}
        options={selectOptions}
      />

      <Button
        variant={isConnected ? "danger" : "primary"}
        onClick={toggleConnection}
        disabled={isConnecting}
        className="w-full"
      >
        {isConnected ? (
          <>
            <Unlink className="w-3.5 h-3.5" /> {t("disconnectDongle")}
          </>
        ) : (
          <>
            {connectionMode === "ble" ? <Bluetooth className="w-3.5 h-3.5" /> : <Link className="w-3.5 h-3.5" />}
            {isConnecting ? t("connecting") : t("connectReceiver")}
          </>
        )}
      </Button>

      {/* Connection status badge */}
      <div className="flex items-center mt-1">
        <StatusBadge
          variant={isConnected ? "success" : "neutral"}
          pulse={isConnected}
          label={getBadgeLabel()}
          className="w-full justify-center py-1.5 rounded-xl text-[10px]"
        />
      </div>

      {/* Projector Window Button */}
      <Button variant="secondary" onClick={handleOpenProjector} className="w-full mt-2">
        <Tv className="w-3.5 h-3.5 text-sky-400" />
        {t("openProjector")}
      </Button>

      {/* Test Mode Toggle */}
      <div className="mt-3 pt-3 border-t border-zinc-800/80 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlaskConical className={`w-3.5 h-3.5 ${isTestMode ? "text-amber-400" : "text-zinc-400"}`} />
            <span className="text-xs font-medium text-zinc-200">{t("testMode")}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isTestMode}
            onClick={() => setIsTestMode(!isTestMode)}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isTestMode ? "bg-amber-500" : "bg-zinc-800"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                isTestMode ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <p className="text-[10px] text-zinc-500 leading-tight">
          {t("testModeDesc")}
        </p>
      </div>
    </div>
  );
}
