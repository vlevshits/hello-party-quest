import { useState, useEffect } from "react";
import { RefreshCw, Unlink, Link, Tv, Bluetooth, Cpu } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "../ui/display/status-badge";
import { Language, TranslateFn } from "../../hooks/useI18n";
import { ConnectionMode, BleDeviceInfo, isTauriRuntime } from "../../services/serialReceiver";
import { ExternalDisplayEvent } from "../../types/enums";
import { PROJECTOR_VIEW_QUERY } from "../../constants";

interface SidebarPortSectionProps {
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  ports: string[];
  bleDevices: BleDeviceInfo[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  isScanning?: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime: number | null;
  language: Language;
  t: TranslateFn;
}

const isIosDevice = () => {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || isTouchMac;
};

export function SidebarPortSection({
  connectionMode,
  setConnectionMode,
  ports,
  bleDevices,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  isScanning = false,
  toggleConnection,
  scanPorts,
  lastPingTime,
  t,
}: SidebarPortSectionProps) {
  const [secondsSinceLastPing, setSecondsSinceLastPing] = useState<number | null>(null);
  const [hasExternalDisplay, setHasExternalDisplay] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setIsIos(isIosDevice());

    if (isTauriRuntime()) {
      invoke<boolean>("is_ios")
        .then((res) => {
          if (!cancelled) setIsIos(res);
        })
        .catch(() => { });
    }

    const checkDisplay = async () => {
      if (!isTauriRuntime()) return;
      try {
        const connected = await invoke<boolean>("has_external_display");
        if (!cancelled) setHasExternalDisplay(connected);
      } catch (e) {
        console.error("Failed to check external display status:", e);
      }
    };

    checkDisplay();

    const handleDisplayChange = (e: Event) => {
      const customEvt = e as CustomEvent<{ connected: boolean; width?: number; height?: number }>;
      if (customEvt.detail && typeof customEvt.detail.connected === "boolean") {
        setHasExternalDisplay(customEvt.detail.connected);
      } else {
        checkDisplay();
      }
    };

    window.addEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
    window.addEventListener("resize", checkDisplay);

    return () => {
      cancelled = true;
      window.removeEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
      window.removeEventListener("resize", checkDisplay);
    };
  }, []);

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
    if (isIos && !hasExternalDisplay) return;
    if (!isTauriRuntime()) {
      window.open(PROJECTOR_VIEW_QUERY, "quest-projector", "width=1280,height=720");
      return;
    }
    try {
      await invoke("open_projector_window");
    } catch (e) {
      console.error("Failed to open projector window:", e);
    }
  };

  const getBadgeLabel = () => {
    if (!isConnected) return t("inactive");
    const base = `${t("receiverConnected")} (${connectionMode === ConnectionMode.Ble ? "BLE" : "USB"})`;
    if (secondsSinceLastPing !== null) {
      return (
        <div className="flex flex-col items-center leading-tight py-0.5">
          <span>{base}</span>
          <span className="text-[9.5px] opacity-75 font-mono normal-case tracking-normal font-normal mt-0.5">
            {secondsSinceLastPing}
            {t("secondsAgo")}
          </span>
        </div>
      );
    }
    return base;
  };

  const selectOptions =
    connectionMode === ConnectionMode.Ble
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
      {/* Mode Selector Tabs (USB Serial vs Bluetooth LE) - Hidden on iOS/iPadOS */}
      {!isIos && (
        <Tabs
          value={connectionMode}
          onValueChange={(val) => setConnectionMode(val as ConnectionMode)}
          className="w-full"
        >
          <TabsList className="w-full grid grid-cols-2 p-1 h-auto">
            <TabsTrigger
              value={ConnectionMode.Serial}
              disabled={isConnected}
              className="min-h-11 gap-1.5 text-xs data-[state=active]:text-sky-400"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{t("usbSerial")}</span>
            </TabsTrigger>
            <TabsTrigger
              value={ConnectionMode.Ble}
              disabled={isConnected}
              className="min-h-11 gap-1.5 text-xs data-[state=active]:text-blue-400"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>{t("bluetoothLe")}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {connectionMode === ConnectionMode.Ble ? t("bleReceiverDevice") : t("usbReceiverPort")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={scanPorts}
          disabled={isConnecting || isConnected || isScanning}
          className="text-muted-foreground hover:text-foreground"
          title={connectionMode === ConnectionMode.Ble ? t("scanBleDevices") : t("rescanUsbPorts")}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="relative">
        <select
          value={selectedPort}
          onChange={(e) => setSelectedPort(e.target.value)}
          disabled={isConnected || isConnecting}
          className="w-full min-h-11 pl-3 pr-8 bg-muted/40 border border-border/80 rounded-xl text-xs text-foreground appearance-none focus:outline-none focus:border-sky-500/60 focus:ring-1 focus:ring-sky-500/40 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {selectOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <Button
        variant={isConnected ? "destructive" : "default"}
        onClick={toggleConnection}
        disabled={isConnecting}
        className="w-full gap-2"
      >
        {isConnected ? (
          <>
            <Unlink className="w-3.5 h-3.5" /> {t("disconnectDongle")}
          </>
        ) : (
          <>
            {connectionMode === ConnectionMode.Ble ? (
              <Bluetooth className="w-3.5 h-3.5" />
            ) : (
              <Link className="w-3.5 h-3.5" />
            )}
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

      {/* Projector Window / External Display Launcher */}
      <div className="flex flex-col gap-2 mt-2 pt-3 border-t border-border/60">
        {isIos && (
          <StatusBadge
            variant={hasExternalDisplay ? "success" : "neutral"}
            pulse={hasExternalDisplay}
            label={
              hasExternalDisplay
                ? t("externalDisplayConnected")
                : t("externalDisplayDisconnected")
            }
            className="w-full justify-center py-1.5 rounded-xl text-[10px]"
          />
        )}

        <Button
          variant="secondary"
          onClick={handleOpenProjector}
          disabled={isIos && !hasExternalDisplay}
          className="w-full whitespace-nowrap gap-2 bg-card/60 border border-border/80 hover:text-sky-300 rounded-xl"
        >
          <Tv className="w-3.5 h-3.5 text-sky-400" />
          {t("openProjector")}
        </Button>

        {isIos && !hasExternalDisplay && (
          <span className="text-[9.5px] text-muted-foreground text-center font-mono leading-tight px-1">
            {t("externalDisplayRequired")}
          </span>
        )}
      </div>
    </div>
  );
}
