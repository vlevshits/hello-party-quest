import { ConsoleViewer } from "@/components/ui";
import { useT } from "../contexts/I18nContext";
import { useConnectionActions, useConnectionState } from "../contexts/ConnectionContext";

interface ConsoleProps {
  className?: string;
}

export function Console({ className }: ConsoleProps) {
  const t = useT();
  const { logs, showRawLogs } = useConnectionState();
  const { setShowRawLogs } = useConnectionActions();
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
