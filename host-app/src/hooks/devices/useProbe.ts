import { useCallback, useEffect, useRef, useState } from "react";
import { serialReceiver } from "../../services/serialReceiver";

export function useProbe() {
  const [probingBoxId, setProbingBoxId] = useState<number | null>(null);
  const probeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    try {
      await serialReceiver.unprobe();
    } catch (e) {
      console.error("Failed to send unprobe command:", e);
    }
  }, [clearProbeTimer]);

  const probeBox = useCallback(
    async (boxId: number) => {
      clearProbeTimer();
      if (probingBoxId === boxId) {
        await unprobeBox();
        return;
      }
      setProbingBoxId(boxId);
      try {
        await serialReceiver.probeBox(boxId);
      } catch (e) {
        console.error(`Failed to probe box ${boxId}:`, e);
      }
      // Auto restore after 6 seconds
      probeTimeoutRef.current = setTimeout(() => {
        unprobeBox();
      }, 6000);
    },
    [probingBoxId, unprobeBox, clearProbeTimer]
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
