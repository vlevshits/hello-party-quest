import { useState, useCallback } from "react";
import { OperatingMode, RoundStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface SimpleModeState {
  mode: OperatingMode.Simple;
  roundStatus: RoundStatus;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useSimpleMode(): SimpleModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Active);

  const startRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  return {
    mode: OperatingMode.Simple,
    roundStatus,
    startRound,
    resetRound
  };
}
