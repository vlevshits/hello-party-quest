import { useEffect, useRef } from "react";
import { Terminal as TerminalIcon } from "lucide-react";

interface ConsoleProps {
  logs: string[];
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  t: (key: any) => string;
}

export function Console({ logs, showRawLogs, setShowRawLogs, t }: ConsoleProps) {
  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  return (
    <div className="p-4 border-t border-zinc-800/80 bg-black/40 h-64 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <TerminalIcon className="w-3.5 h-3.5 text-zinc-500" />
          <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider font-mono">
            {t("liveSerialConsole")}
          </span>
        </div>
        
        <label className="flex items-center gap-1.5 cursor-pointer text-[10px] text-zinc-500 hover:text-zinc-300 font-sans transition-colors select-none">
          <input
            type="checkbox"
            checked={showRawLogs}
            onChange={(e) => setShowRawLogs(e.target.checked)}
            className="w-3.5 h-3.5 bg-zinc-900 border-zinc-800 rounded focus:ring-0 focus:ring-offset-0 text-sky-500 accent-sky-500 cursor-pointer"
          />
          <span>{t("verboseLogs")}</span>
        </label>
      </div>
      <div className="flex-1 overflow-y-auto font-mono text-[10px] text-zinc-400 flex flex-col gap-1 pr-1">
        {logs.map((log, index) => (
          <div key={index} className="leading-relaxed break-all">
            {log}
          </div>
        ))}
        <div ref={consoleEndRef} />
      </div>
    </div>
  );
}
