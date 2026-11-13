import { useEffect, useState } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "../infra/useAsyncAction";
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
  const t = useT();
  const { toast } = useToast();
  const [isMasterPaused, setIsMasterPaused] = useState<boolean>(false);

  const { run: sendMasterPause } = useAsyncAction(
    async (paused: boolean) => {
      if (paused) {
        await serialReceiver.pauseAll();
      } else {
        await serialReceiver.resumeAll();
      }
    },
    {
      errorMessage: "Failed to toggle master pause:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  // Reset master pause state if hardware receiver disconnects
  useEffect(() => {
    if (!isConnected && !isTestMode) {
      setIsMasterPaused(false);
    }
  }, [isConnected, isTestMode]);

  const toggleMasterPause = useEventCallback(async () => {
    const next = !isMasterPaused;
    setIsMasterPaused(next);
    await sendMasterPause(next);
  });

  return {
    isMasterPaused,
    toggleMasterPause,
  };
}
