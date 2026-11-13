import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "../infra/useAsyncAction";
import { serialReceiver } from "../../services/serialReceiver";

export function useProbe() {
  const t = useT();
  const { toast } = useToast();
  const [probingBoxId, setProbingBoxId] = useState<number | null>(null);
  const probeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { run: sendUnprobe } = useAsyncAction(
    async () => {
      await serialReceiver.unprobe();
    },
    {
      errorMessage: "Failed to send unprobe command:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const { run: sendProbeBox } = useAsyncAction(
    async (boxId: number) => {
      await serialReceiver.probeBox(boxId);
    },
    {
      errorMessage: "Failed to probe box:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const clearProbeTimer = useCallback(() => {
    if (probeTimeoutRef.current) {
      clearTimeout(probeTimeoutRef.current);
      probeTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearProbeTimer();
  }, [clearProbeTimer]);

  const unprobeBox = useCallback(async () => {
    clearProbeTimer();
    setProbingBoxId(null);
    await sendUnprobe();
  }, [clearProbeTimer, sendUnprobe]);

  const probeBox = useCallback(
    async (boxId: number) => {
      clearProbeTimer();
      if (probingBoxId === boxId) {
        await unprobeBox();
        return;
      }
      setProbingBoxId(boxId);
      await sendProbeBox(boxId);
      // Auto restore after 6 seconds
      probeTimeoutRef.current = setTimeout(() => {
        unprobeBox();
      }, 6000);
    },
    [probingBoxId, unprobeBox, clearProbeTimer, sendProbeBox]
  );

  const resetProbeState = useCallback(() => {
    clearProbeTimer();
    setProbingBoxId(null);
  }, [clearProbeTimer]);

  return {
    probingBoxId,
    probeBox,
    unprobeBox,
    resetProbeState,
  };
}
