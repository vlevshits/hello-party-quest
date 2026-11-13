import { useEffect, useState } from "react";
import { useEventCallback } from "../infra/useEventCallback";
import { serialReceiver } from "../../services/serialReceiver";

interface UseMasterPauseOptions {
  isConnected: boolean;
  isTestMode: boolean;
}

export function useMasterPause({
  isConnected,
  isTestMode,
}: UseMasterPauseOptions) {
  const [isMasterPaused, setIsMasterPaused] = useState<boolean>(false);

  // Reset master pause state if hardware receiver disconnects
  useEffect(() => {
    if (!isConnected && !isTestMode) {
      setIsMasterPaused(false);
    }
  }, [isConnected, isTestMode]);

  const toggleMasterPause = useEventCallback(async () => {
    const next = !isMasterPaused;
    setIsMasterPaused(next);
    if (next) {
      serialReceiver.pauseAll().catch(console.error);
    } else {
      serialReceiver.resumeAll().catch(console.error);
    }
  });

  return {
    isMasterPaused,
    toggleMasterPause,
  };
}
