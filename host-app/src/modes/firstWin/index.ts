import { useState, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, BoxEventStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface FirstWinModeState {
  mode: OperatingMode.FirstWin;
  roundStatus: RoundStatus;
  winnerId: number | null;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useFirstWinMode(): FirstWinModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);

  const startRound = useCallback(async () => {
    setWinnerId(null);
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setWinnerId(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Active) {
            setWinnerId(payload.box_id);
            serialReceiver.lockOthers(payload.box_id).catch(console.error);
            return RoundStatus.Checking;
          }
          return prevStatus;
        });
      }
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return {
    mode: OperatingMode.FirstWin,
    roundStatus,
    winnerId,
    startRound,
    resetRound
  };
}
