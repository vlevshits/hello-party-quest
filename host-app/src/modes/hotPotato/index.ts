import { useState, useCallback } from "react";
import { OperatingMode, RoundStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface HotPotatoModeState {
  mode: OperatingMode.HotPotato;
  roundStatus: RoundStatus;
  hotBoxId: number | null;
  setHotBoxId: (id: number | null) => void;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useHotPotatoMode(): HotPotatoModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [hotBoxId, setHotBoxId] = useState<number | null>(null);

  const startRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setHotBoxId(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  return {
    mode: OperatingMode.HotPotato,
    roundStatus,
    hotBoxId,
    setHotBoxId,
    startRound,
    resetRound
  };
}
