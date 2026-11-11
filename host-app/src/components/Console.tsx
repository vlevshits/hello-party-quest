import { ConsoleViewer } from "./ui/display/console-viewer";
import { TranslateFn } from "../hooks/useI18n";

interface ConsoleProps {
  logs: string[];
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  t: TranslateFn;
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
