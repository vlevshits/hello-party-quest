import { useEffect, useRef } from "react";
import { Terminal as TerminalIcon } from "lucide-react";
import { cn } from "../../../lib/utils";
import { Checkbox } from "../input/checkbox";

export interface ConsoleViewerProps {
  logs: string[];
  showRawLogs: boolean;
  onToggleRawLogs: (val: boolean) => void;
  title?: string;
  verboseLabel?: string;
  className?: string;
}

export function ConsoleViewer({
  logs,
  showRawLogs,
  onToggleRawLogs,
  title = "LIVE SERIAL CONSOLE",
  verboseLabel = "Verbose Logs",
  className,
}: ConsoleViewerProps) {
  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const renderLogLine = (log: string) => {
    const match = log.match(/^(\[[^\]]+\])\s*(.*)/);
    if (!match) return <span className="text-zinc-300">{log}</span>;

    const timestamp = match[1];
    const msg = match[2];

    let colorClass = "text-zinc-300";
    if (msg.includes("RX:") || msg.includes("RX Serial event:")) {
      colorClass = "text-emerald-400";
    } else if (msg.includes("TX Command:") || msg.includes("TX:")) {
      colorClass = "text-sky-400";
    } else if (msg.includes("System:") || msg.includes("Discovery:")) {
      colorClass = "text-violet-400";
    } else if (msg.toLowerCase().includes("error") || msg.toLowerCase().includes("failed")) {
      colorClass = "text-red-400 font-medium";
    }

    return (
      <>
        <span className="text-zinc-600 mr-2 shrink-0 select-none">{timestamp}</span>
        <span className={colorClass}>{msg}</span>
      </>
    );
  };

  return (
    <div
      className={cn(
        "p-4 border-t border-zinc-800/80 bg-zinc-950/60 backdrop-blur-md rounded-b-2xl h-64 flex flex-col justify-between",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <div className="flex items-center gap-2">
          <TerminalIcon className="w-3.5 h-3.5 text-zinc-500" />
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-mono">
            {title}
          </span>
        </div>

        <Checkbox
          checked={showRawLogs}
          onChange={(e) => onToggleRawLogs(e.target.checked)}
          label={verboseLabel}
          className="text-[10px]"
        />
      </div>

      <div className="flex-1 overflow-y-auto font-mono text-[10px] flex flex-col gap-1 pr-1">
        {logs.map((log, index) => (
          <div key={index} className="leading-relaxed break-all flex items-start">
            {renderLogLine(log)}
          </div>
        ))}
        <div ref={consoleEndRef} />
      </div>
    </div>
  );
}
