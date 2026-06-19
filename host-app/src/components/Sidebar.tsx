import { useState, useEffect } from "react";
import { Zap, RefreshCw, Unlink, Link } from "lucide-react";
import { Console } from "./Console";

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
        {/* Logo / Header */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Zap className="w-5 h-5 text-white animate-pulse" />
          </div>
          <div>
            <h1 className="font-semibold text-sm tracking-wide text-zinc-200">QUEST HUB</h1>
            <p className="text-[10px] text-zinc-500 font-mono">MACRO ROUTER V1.0</p>
          </div>
        </div>

        <hr className="border-zinc-800" />

        {/* Serial Port Section */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
              USB Receiver Port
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
              <option value="">No ports found</option>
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
            className={`w-full flex items-center justify-center gap-2 p-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
              isConnected
                ? "bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700"
                : "bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg shadow-sky-500/10"
            }`}
          >
            {isConnected ? (
              <>
                <Unlink className="w-3.5 h-3.5" /> Disconnect Dongle
              </>
            ) : (
              <>
                <Link className="w-3.5 h-3.5" /> {isConnecting ? "Connecting..." : "Connect Receiver"}
              </>
            )}
          </button>

          {/* Connection Status indicator */}
          <div className="flex items-center gap-2 mt-2 px-1 text-xs">
            <div
              className={`w-2 h-2 rounded-full ${
                isConnected ? "bg-emerald-500 animate-ping" : "bg-zinc-600"
              }`}
            />
            <span className={isConnected ? "text-emerald-400 font-medium" : "text-zinc-500"}>
              {isConnected ? "Receiver Connected (115200)" : "Inactive"}
            </span>
          </div>
          {isConnected && (
            <div className="text-[10px] text-zinc-500 mt-1.5 font-mono pl-4 flex items-center gap-1.5 animate-fade-in">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-sky-500"></span>
              </span>
              <span>
                Last Ping: {secondsSinceLastPing !== null ? `${secondsSinceLastPing}s ago` : "Waiting..."}
              </span>
            </div>
          )}
        </div>

        <hr className="border-zinc-800" />

        {/* Quick Info / Hardware Docs */}
        <div className="flex flex-col gap-2.5 text-xs text-zinc-400">
          <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
            Ecosystem Pins
          </span>
          <div className="bg-zinc-900/60 rounded-lg p-3 border border-zinc-800/80 flex flex-col gap-1.5 font-mono text-[11px]">
            <div className="flex justify-between">
              <span>Onboard LED:</span>
              <span className="text-sky-400">GPIO 8</span>
            </div>
            <div className="flex justify-between">
              <span>BOOT Button:</span>
              <span className="text-sky-400">GPIO 9</span>
            </div>
            <div className="flex justify-between">
              <span>Receiver MAC:</span>
              <span className="text-zinc-500">DE:AD:BE...</span>
            </div>
          </div>
        </div>
      </div>

      <Console logs={logs} showRawLogs={showRawLogs} setShowRawLogs={setShowRawLogs} />
    </aside>
  );
}
