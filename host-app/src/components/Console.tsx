import { ConsoleViewer } from "./ui/display/console-viewer";

interface ConsoleProps {
  logs: string[];
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  t: (key: any) => string;
  className?: string;
}

export function Console({ logs, showRawLogs, setShowRawLogs, t, className }: ConsoleProps) {
  return (
    <ConsoleViewer
      logs={logs}
      showRawLogs={showRawLogs}
      onToggleRawLogs={setShowRawLogs}
      title={t("liveSerialConsole")}
      verboseLabel={t("verboseLogs")}
      className={className}
    />
  );
}
