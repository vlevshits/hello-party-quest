import { ConsoleViewer } from "@/components/ui";
import { useT } from "../contexts/I18nContext";

interface ConsoleProps {
  logs: string[];
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  className?: string;
}

export function Console({ logs, showRawLogs, setShowRawLogs, className }: ConsoleProps) {
  const t = useT();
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
