import React, { useState, useEffect, useRef } from "react";
import { RefreshCw, Unlink, Link, Tv, Bluetooth, Cpu, Minus, Plus, Trash2, Upload } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
        <Tabs
          value={connectionMode}
          onValueChange={(val) => setConnectionMode(val as ConnectionMode)}
          className="w-full"
        >
          <TabsList className="w-full grid grid-cols-2 p-1">
            <TabsTrigger
              value="serial"
              disabled={isConnected}
              className="gap-1.5 text-xs data-[state=active]:text-sky-400"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{t("usbSerial")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="ble"
              disabled={isConnected}
              className="gap-1.5 text-xs data-[state=active]:text-blue-400"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>{t("bluetoothLe")}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {connectionMode === "ble" ? t("bleReceiverDevice") : t("usbReceiverPort")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={scanPorts}
          disabled={isConnecting || isConnected || isScanning}
          className="h-6 w-6 text-muted-foreground hover:text-foreground"
          title={connectionMode === "ble" ? t("scanBleDevices") : t("rescanUsbPorts")}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="relative">
        <select
          value={selectedPort}
          onChange={(e) => setSelectedPort(e.target.value)}
          disabled={isConnected || isConnecting}
          className="w-full h-9 pl-3 pr-8 bg-muted/40 border border-border/80 rounded-xl text-xs text-foreground appearance-none focus:outline-none focus:border-sky-500/60 focus:ring-1 focus:ring-sky-500/40 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
      <div className="flex flex-col gap-3 mt-2 pt-3 border-t border-border/60">
        <Button
          variant="secondary"
          onClick={handleOpenProjector}
          disabled={isIos && !hasExternalDisplay}
          title={isIos && !hasExternalDisplay ? t("connectExternalDisplayTooltip") : undefined}
          className="w-full whitespace-nowrap gap-2"
        >
          <Tv className="w-3.5 h-3.5 text-sky-400" />
          {t("openProjector")}
        </Button>

        {/* Stepper Zoom Controls */}
        <div className="flex items-center justify-between bg-card/60 border border-border/80 rounded-xl px-3 py-1.5 shadow-sm backdrop-blur-sm">
          <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("projectorZoom")}
          </span>

          <div className="flex items-center bg-zinc-950 border border-border/80 rounded-xl p-0.5 shadow-inner">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onProjectorZoomChange(Math.max(1, Number((projectorZoom - 0.25).toFixed(2))))}
              disabled={projectorZoom <= 1}
              className="h-7 w-7 rounded-lg"
              title={t("zoomOut")}
              aria-label={t("zoomOut")}
            >
              <Minus className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono text-xs font-bold text-sky-400 w-14 text-center select-none tabular-nums">
              {projectorZoom % 1 === 0 ? `${projectorZoom}.0x` : `${projectorZoom}x`}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onProjectorZoomChange(Math.min(3, Number((projectorZoom + 0.25).toFixed(2))))}
              disabled={projectorZoom >= 3}
              className="h-7 w-7 rounded-lg"
              title={t("zoomIn")}
              aria-label={t("zoomIn")}
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Projector Title Input */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
            {t("projectorTitleSetting")}
          </label>
          <Input
            value={projectorTitle}
            onChange={(e) => onProjectorTitleChange(e.target.value)}
            placeholder={t("projectorTitlePlaceholder")}
            className="font-mono"
          />
        </div>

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
            <div className="flex items-center gap-2 p-2 bg-card/60 border border-border/80 rounded-xl">
              <div
                className="w-10 h-10 rounded-lg bg-cover bg-center border border-border/80 shrink-0"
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
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onProjectorBgImageChange(null)}
                className="h-7 w-7 rounded-lg text-muted-foreground hover:text-destructive"
                title={t("removeBgImage")}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bgFileInputRef.current?.click()}
              disabled={isUploadingBg}
              className="w-full text-xs gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploadingBg ? t("waiting") : t("uploadBgImage")}
            </Button>
          )}
        </div>

        {isIos && !hasExternalDisplay && (
          <span className="text-[9.5px] text-muted-foreground text-center font-mono leading-tight px-1">
            {t("externalDisplayRequired")}
          </span>
        )}
      </div>
    </div>
  );
}
