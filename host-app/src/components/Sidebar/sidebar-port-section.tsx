import { useState, useEffect } from "react";
import { RefreshCw, Unlink, Link, Tv } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "../ui/button/button";
import { Select } from "../ui/input/select";
import { StatusBadge } from "../ui/display/status-badge";
import { Language } from "../../hooks/useI18n";

interface SidebarPortSectionProps {
  ports: string[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime: number | null;
  language: Language;
  t: (key: any) => string;
}

export function SidebarPortSection({
  ports,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  toggleConnection,
  scanPorts,
  lastPingTime,
  language,
  t,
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

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
          {t("usbReceiverPort")}
        </span>
        <button
          type="button"
          onClick={scanPorts}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          title="Rescan USB ports"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <Select
        value={selectedPort}
        onChange={(e) => setSelectedPort(e.target.value)}
        disabled={isConnected}
        options={
          ports.length === 0
            ? [{ value: "", label: t("noPortsFound") }]
            : ports.map((p) => ({ value: p, label: p }))
        }
      />

      <Button
        variant={isConnected ? "secondary" : "primary"}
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
            <Link className="w-3.5 h-3.5" /> {isConnecting ? t("connecting") : t("connectReceiver")}
          </>
        )}
      </Button>

      {/* Connection status badge */}
      <div className="flex items-center justify-between mt-1 px-1">
        <StatusBadge
          variant={isConnected ? "success" : "neutral"}
          pulse={isConnected}
          label={isConnected ? t("receiverConnected") : t("inactive")}
        />
        {isConnected && secondsSinceLastPing !== null && (
          <span className="text-[10px] text-zinc-500 font-mono">
            {t("lastPing")}{secondsSinceLastPing}s {language === "ru" ? "назад" : "ago"}
          </span>
        )}
      </div>

      {/* Projector Window Button */}
      <Button variant="secondary" onClick={handleOpenProjector} className="w-full mt-2">
        <Tv className="w-3.5 h-3.5 text-sky-400" />
        {t("openProjector")}
      </Button>
    </div>
  );
}
