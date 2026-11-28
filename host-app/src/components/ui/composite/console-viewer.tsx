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
    if (!match) return <span className="text-foreground/90 dark:text-zinc-300">{log}</span>;

    const timestamp = match[1] ?? "";
    const msg = match[2] ?? "";

    let colorClass = "text-foreground/90 dark:text-zinc-300";
    if (msg.includes("RX:") || msg.includes("RX Serial event:")) {
      colorClass = "text-emerald-700 dark:text-emerald-400";
    } else if (msg.includes("TX Command:") || msg.includes("TX:")) {
      colorClass = "text-sky-700 dark:text-sky-400";
    } else if (msg.includes("System:") || msg.includes("Discovery:")) {
      colorClass = "text-violet-700 dark:text-violet-400";
    } else if (msg.toLowerCase().includes("error") || msg.toLowerCase().includes("failed")) {
      colorClass = "text-red-600 dark:text-red-400 font-medium";
    }

    return (
      <>
        <span className="text-muted-foreground/70 dark:text-zinc-600 mr-2 shrink-0 select-none">{timestamp}</span>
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
        "w-full bg-card/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-border/80 flex flex-col shrink-0 transition-all duration-200 select-none",
        className
      )}
    >
      {/* Header bar (Always visible, click to toggle collapse/expand) */}
      <div
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="px-4 py-2 flex items-center justify-between gap-3 hover:bg-muted/60 dark:hover:bg-zinc-900/50 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2.5">
          {/* Chevron expand/collapse button */}
          <button
            type="button"
            aria-expanded={!isCollapsed}
            aria-label={title}
            title={title}
            onClick={(e) => {
              e.stopPropagation();
              setIsCollapsed(!isCollapsed);
            }}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer -ml-2 -my-2"
          >
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronUp className="w-4 h-4 text-muted-foreground" />
            )}
          </button>

          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-mono">
            {title}
          </span>

          <span className="text-[9px] font-mono text-muted-foreground px-1.5 py-0.5 rounded bg-muted border border-border">
            {logs.length}
          </span>

          {/* Verbose Logs Checkbox (Placed right next to title & count badge when expanded) */}
          {!isCollapsed && (
            <div
              className="ml-2 pl-3 border-l border-border/80 flex items-center"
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
        <div className="px-4 pb-3 pt-1 border-t border-border/60 h-44 sm:h-52 overflow-y-auto font-mono text-[10px] flex flex-col gap-1 pr-2 custom-scrollbar">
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
