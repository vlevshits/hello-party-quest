import { useState, useEffect } from "react";
import { Zap, RefreshCw, Unlink, Link, Tv } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Console } from "./Console";
import { Language } from "../hooks/useI18n";

interface SidebarProps {
  ports: string[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  logs: string[];
  lastPingTime: number | null;
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: any) => string;
}

export function Sidebar({
  ports,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  toggleConnection,
  scanPorts,
  logs,
  lastPingTime,
  showRawLogs,
  setShowRawLogs,
  language,
  setLanguage,
  t,
}: SidebarProps) {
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

  return (
    <aside className="w-80 glass flex flex-col justify-between border-r border-zinc-800/80">
      <div className="p-5 flex flex-col gap-5 overflow-y-auto">
        {/* Logo & Language Switcher Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center border border-sky-400/20 shadow-lg shadow-indigo-500/20 relative overflow-hidden">
              <div className="absolute inset-0 bg-sky-400/10 blur-md animate-pulse" />
              <Zap className="w-5 h-5 text-white animate-pulse relative z-10" />
            </div>
            <div>
              <h1 className="font-semibold text-sm tracking-wide text-zinc-200">QUEST HUB</h1>
              <p className="text-[10px] text-zinc-500 font-mono">{t("logoSub")}</p>
            </div>
          </div>

          {/* Lang Selector */}
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800/80 rounded-lg p-0.5 text-[9px] font-mono select-none shadow-inner">
            <button
              onClick={() => setLanguage("en")}
              className={`px-2 py-1 rounded-md transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] ${
                language === "en" ? "bg-zinc-800 text-sky-400 font-bold shadow shadow-black/20" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLanguage("ru")}
              className={`px-2 py-1 rounded-md transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] ${
                language === "ru" ? "bg-zinc-800 text-sky-400 font-bold shadow shadow-black/20" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              RU
            </button>
          </div>
        </div>

        <hr className="border-zinc-800" />

        {/* Serial Port Section */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
              {t("usbReceiverPort")}
            </span>
            <button
              onClick={scanPorts}
              className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="Rescan USB ports"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          
          <select
            value={selectedPort}
            onChange={(e) => setSelectedPort(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-xs text-zinc-300 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-transparent transition-all"
            disabled={isConnected}
          >
            {ports.length === 0 ? (
              <option value="">{t("noPortsFound")}</option>
            ) : (
              ports.map((port) => (
                <option key={port} value={port}>
                  {port}
                </option>
              ))
            )}
          </select>

          <button
            onClick={toggleConnection}
            disabled={isConnecting}
            className={`w-full flex items-center justify-center gap-2 p-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
              isConnected
                ? "bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700"
                : "bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg shadow-sky-500/10"
            }`}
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
          </button>

          {/* Connection Status indicator */}
          <div className="flex items-center gap-2 mt-2 px-1 text-xs">
            <div
              className={`w-2 h-2 rounded-full ${
                isConnected ? "bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-zinc-650"
              }`}
            />
            <span className={isConnected ? "text-emerald-400 font-medium" : "text-zinc-500"}>
              {isConnected ? t("receiverConnected") : t("inactive")}
            </span>
          </div>
          {isConnected && (
            <div className="text-[10px] text-zinc-500 mt-1.5 font-mono pl-4 flex items-center gap-1.5 animate-fade-in">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-sky-500"></span>
              </span>
              <span>
                {t("lastPing")}{secondsSinceLastPing !== null ? `${secondsSinceLastPing}s ${t("waiting") ? (language === "ru" ? "назад" : "ago") : ""}` : t("waiting")}
              </span>
            </div>
          )}

          {/* Projector Screen Button */}
          <button
            onClick={async () => {
              try {
                await invoke("open_projector_window");
              } catch (e) {
                console.error("Failed to open projector window:", e);
              }
            }}
            className="w-full flex items-center justify-center gap-2 mt-3.5 p-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border border-zinc-800 rounded-lg text-xs font-semibold tracking-wide transition duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow shadow-black/20"
          >
            <Tv className="w-3.5 h-3.5 text-sky-400" />
            {t("openProjector")}
          </button>
        </div>

        <hr className="border-zinc-800" />

        {/* Quick Info / Hardware Docs */}
        <div className="flex flex-col gap-2.5 text-xs text-zinc-400">
          <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
            {t("ecosystemPins")}
          </span>
          <div className="bg-zinc-950/40 rounded-xl p-3 border border-zinc-800/60 flex flex-col gap-1.5 font-mono text-[11px] shadow-inner">
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("onboardLed")}</span>
              <span className="text-sky-400 font-bold">GPIO 8</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("bootButtonLabel")}</span>
              <span className="text-sky-400 font-bold">GPIO 9</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">{t("receiverMacLabel")}</span>
              <span className="text-zinc-400">DE:AD:BE...</span>
            </div>
          </div>
        </div>
      </div>

      <Console logs={logs} showRawLogs={showRawLogs} setShowRawLogs={setShowRawLogs} t={t} />
    </aside>
  );
}
