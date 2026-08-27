import React, { useState, useEffect, useRef } from "react";
import { RefreshCw, Unlink, Link, Tv, Bluetooth, Cpu, Minus, Plus, Trash2, Upload } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "../ui/button/button";
import { Input } from "../ui/input/input";
import { Select } from "../ui/input/select";
import { StatusBadge } from "../ui/display/status-badge";
import { Language } from "../../hooks/useI18n";
import { ConnectionMode, BleDeviceInfo } from "../../services/serialReceiver";
import { optimizeImageFile } from "../../lib/imageOptimizer";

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
  t: (key: any) => string;
  projectorZoom?: number;
  onProjectorZoomChange?: (zoom: number) => void;
  projectorTitle?: string;
  onProjectorTitleChange?: (title: string) => void;
  projectorBgImage?: string | null;
  onProjectorBgImageChange?: (bg: string | null) => void;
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
  language,
  t,
  projectorZoom = 2,
  onProjectorZoomChange = () => {},
  projectorTitle = "QUEST SPECTATOR",
  onProjectorTitleChange = () => {},
  projectorBgImage = null,
  onProjectorBgImageChange = () => {},
}: SidebarPortSectionProps) {
  const [secondsSinceLastPing, setSecondsSinceLastPing] = useState<number | null>(null);
  const [hasExternalDisplay, setHasExternalDisplay] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsIos(isIosDevice());
    const checkDisplay = async () => {
      try {
        const connected = await invoke<boolean>("has_external_display");
        setHasExternalDisplay(connected);
      } catch (e) {
        console.error("Failed to check external display status:", e);
      }
    };

    checkDisplay();

    const handleDisplayChange = (e: Event) => {
      const customEvt = e as CustomEvent<{ connected: boolean }>;
      if (customEvt.detail && typeof customEvt.detail.connected === "boolean") {
        setHasExternalDisplay(customEvt.detail.connected);
      } else {
        checkDisplay();
      }
    };

    window.addEventListener("external_display_changed", handleDisplayChange);
    window.addEventListener("resize", checkDisplay);

    return () => {
      window.removeEventListener("external_display_changed", handleDisplayChange);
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
    try {
      await invoke("open_projector_window");
    } catch (e) {
      console.error("Failed to open projector window:", e);
    }
  };

  const handleBgFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const optimizedUrl = await optimizeImageFile(file, 1920, 0.85);
      onProjectorBgImageChange(optimizedUrl);
    } catch (err) {
      console.error("Failed to optimize background image:", err);
    } finally {
      setIsUploadingBg(false);
      if (bgFileInputRef.current) {
        bgFileInputRef.current.value = "";
      }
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
      {/* Mode Selector Tabs (USB Serial vs Bluetooth LE) - Hidden on iOS/iPadOS */}
      {!isIos && (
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
      )}

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
          {connectionMode === "ble" ? t("bleReceiverDevice") : t("usbReceiverPort")}
        </span>
        <button
          type="button"
          onClick={scanPorts}
          disabled={isConnecting || isConnected || isScanning}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
          title={connectionMode === "ble" ? t("scanBleDevices") : t("rescanUsbPorts")}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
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

      {/* Projector Window & Settings Controls */}
      <div className="flex flex-col gap-3 mt-2 pt-3 border-t border-zinc-900">
        <Button
          variant="secondary"
          onClick={handleOpenProjector}
          disabled={isIos && !hasExternalDisplay}
          title={isIos && !hasExternalDisplay ? t("connectExternalDisplayTooltip") : undefined}
          className="w-full whitespace-nowrap"
        >
          <Tv className="w-3.5 h-3.5 text-sky-400" />
          {t("openProjector")}
        </Button>

        {/* Stepper Zoom Controls */}
        <div className="flex items-center justify-between bg-zinc-900/60 border border-zinc-800/80 rounded-xl px-3 py-1.5 shadow-sm">
          <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
            {t("projectorZoom")}
          </span>

          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5 shadow-inner">
            <button
              type="button"
              onClick={() => onProjectorZoomChange(Math.max(1, Number((projectorZoom - 0.25).toFixed(2))))}
              disabled={projectorZoom <= 1}
              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
              title={t("zoomOut")}
              aria-label={t("zoomOut")}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs font-bold text-sky-400 w-14 text-center select-none tabular-nums">
              {projectorZoom % 1 === 0 ? `${projectorZoom}.0x` : `${projectorZoom}x`}
            </span>
            <button
              type="button"
              onClick={() => onProjectorZoomChange(Math.min(3, Number((projectorZoom + 0.25).toFixed(2))))}
              disabled={projectorZoom >= 3}
              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
              title={t("zoomIn")}
              aria-label={t("zoomIn")}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Projector Title Input */}
        <Input
          label={t("projectorTitleSetting")}
          value={projectorTitle}
          onChange={(e) => onProjectorTitleChange(e.target.value)}
          placeholder={t("projectorTitlePlaceholder")}
          className="font-mono"
        />

        {/* Projector Background Image Customization */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
            {t("projectorBgImage")}
          </label>
          <input
            type="file"
            ref={bgFileInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleBgFileSelect}
          />

          {projectorBgImage ? (
            <div className="flex items-center gap-2 p-2 bg-zinc-950 border border-zinc-800 rounded-xl">
              <div
                className="w-10 h-10 rounded-lg bg-cover bg-center border border-zinc-700 shrink-0"
                style={{ backgroundImage: `url(${projectorBgImage})` }}
              />
              <div className="flex-1 min-w-0">
                <span className="text-[11px] text-zinc-300 truncate block font-mono">
                  {t("projectorBgImage")}
                </span>
                <span className="text-[9px] text-emerald-400 font-mono">
                  {t("statusSuccess")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onProjectorBgImageChange(null)}
                className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
                title={t("removeBgImage")}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bgFileInputRef.current?.click()}
              disabled={isUploadingBg}
              className="w-full text-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploadingBg ? t("waiting") : t("uploadBgImage")}
            </Button>
          )}
        </div>

        {isIos && !hasExternalDisplay && (
          <span className="text-[9.5px] text-zinc-500 text-center font-mono leading-tight px-1">
            {t("externalDisplayRequired")}
          </span>
        )}
      </div>
    </div>
  );
}
