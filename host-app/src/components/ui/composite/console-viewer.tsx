import { useEffect, useRef, useState } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Checkbox } from "../primitives/checkbox";

export interface ConsoleViewerProps {
  logs: string[];
  showRawLogs: boolean;
  onToggleRawLogs: (val: boolean) => void;
  title?: string;
  verboseLabel?: string;
  className?: string;
  defaultCollapsed?: boolean;
}

export function ConsoleViewer({
  logs,
  showRawLogs,
  onToggleRawLogs,
  title = "LIVE SERIAL CONSOLE",
  verboseLabel = "Verbose Logs",
  className,
  defaultCollapsed = true
}: ConsoleViewerProps) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCollapsed) {
      consoleEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, isCollapsed]);

  const renderLogLine = (log: string) => {
    const match = log.match(/^(\[[^\]]+\])\s*(.*)/);
    if (!match) return <span className="text-zinc-300">{log}</span>;

    const timestamp = match[1] ?? "";
    const msg = match[2] ?? "";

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
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
      className={cn(
        "w-full bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800/80 flex flex-col shrink-0 transition-all duration-200 select-none",
        className
      )}
    >
      {/* Header bar (Always visible, click to toggle collapse/expand) */}
      <div
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="px-4 py-2 flex items-center justify-between gap-3 hover:bg-zinc-900/50 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2.5">
          {/* Chevron expand/collapse button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsCollapsed(!isCollapsed);
            }}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer -ml-1"
            title={isCollapsed ? "Expand Console" : "Collapse Console"}
          >
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider font-mono">
            {title}
          </span>

          <span className="text-[9px] font-mono text-zinc-500 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800">
            {logs.length}
          </span>

          {/* Verbose Logs Checkbox (Placed right next to title & count badge when expanded) */}
          {!isCollapsed && (
            <div
              className="ml-2 pl-3 border-l border-zinc-800/80 flex items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={showRawLogs}
                onChange={(e) => onToggleRawLogs(e.target.checked)}
                label={verboseLabel}
                className="text-[10px]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Expanded Logs Output */}
      {!isCollapsed && (
        <div className="px-4 pb-3 pt-1 border-t border-zinc-800/60 h-44 sm:h-52 overflow-y-auto font-mono text-[10px] flex flex-col gap-1 pr-2 custom-scrollbar">
          {logs.map((log, index) => (
            <div key={index} className="leading-relaxed break-all flex items-start">
              {renderLogLine(log)}
            </div>
          ))}
          <div ref={consoleEndRef} />
        </div>
      )}
    </div>
  );
}
