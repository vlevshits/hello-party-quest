import { useState, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface ColorMatchModeOptions {
  boxes: ButtonBox[];
}

export interface ColorMatchModeState {
  mode: OperatingMode.ColorMatch;
  roundStatus: RoundStatus;
  winnerId: number | null;
  setWinnerId: (id: number | null) => void;
  targetBoxId: number | null;
  setTargetBoxId: (id: number | null) => void;
  roundResult: RoundResultType;
  setRoundResult: (result: RoundResultType) => void;
  startRound: () => Promise<void>;
  successRound: () => Promise<void>;
  skipRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useColorMatchMode({ boxes }: ColorMatchModeOptions): ColorMatchModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [targetBoxId, setTargetBoxId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);

  const startRound = useCallback(async () => {
    setTargetBoxId(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const successRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Finished);
    setRoundResult(RoundResult.Success);
    if (winnerId !== null) {
      await serialReceiver.lockBox(winnerId).catch(console.error);
    }
  }, [winnerId]);

  const skipRound = useCallback(async () => {
    if (winnerId !== null) {
      await serialReceiver.lockBox(winnerId).catch(console.error);
    }
    setRoundStatus(RoundStatus.Active);
    setWinnerId(null);
    for (const b of boxes) {
      if (b.id !== winnerId) {
        await serialReceiver.unlockBox(b.id).catch(console.error);
      }
    }
  }, [boxes, winnerId]);

  const resetRound = useCallback(async () => {
    setTargetBoxId(null);
    setRoundResult(null);
    setWinnerId(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxes) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [boxes]);

  return {
    mode: OperatingMode.ColorMatch,
    roundStatus,
    winnerId,
    setWinnerId,
    targetBoxId,
    setTargetBoxId,
    roundResult,
    setRoundResult,
    startRound,
    successRound,
    skipRound,
    resetRound
  };
}
