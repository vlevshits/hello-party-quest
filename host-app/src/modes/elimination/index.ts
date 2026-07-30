import { useState, useRef, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface EliminationModeOptions {
  boxes: ButtonBox[];
}

export interface EliminationModeState {
  mode: OperatingMode.Elimination;
  roundStatus: RoundStatus;
  elimPressTimestamps: Record<number, number>;
  setElimPressTimestamps: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  elimEliminatedIds: number[];
  elimRound: number;
  elimWinnerId: number | null;
  setElimWinnerId: (id: number | null) => void;
  startRound: () => Promise<void>;
  elimEvaluate: () => Promise<void>;
  elimStartNextRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useEliminationMode({ boxes }: EliminationModeOptions): EliminationModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [elimPressTimestamps, setElimPressTimestamps] = useState<Record<number, number>>({});
  const [elimEliminatedIds, setElimEliminatedIds] = useState<number[]>([]);
  const [elimRound, setElimRound] = useState<number>(0);
  const [elimWinnerId, setElimWinnerId] = useState<number | null>(null);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const resetRound = useCallback(async () => {
    setElimPressTimestamps({});
    setElimEliminatedIds([]);
    setElimRound(0);
    setElimWinnerId(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, []);

  const elimEvaluate = useCallback(async () => {
    const entries = Object.entries(elimPressTimestamps).map(([id, ts]) => ({
      id: Number(id),
      ts
    }));
    if (entries.length === 0) return;
    entries.sort((a, b) => b.ts - a.ts);
    const slowestId = entries[0].id;
    setElimEliminatedIds((prev) => [...prev, slowestId]);
    await serialReceiver.lockBox(slowestId).catch(console.error);
    await serialReceiver.setColor(slowestId, 255, 0, 0).catch(console.error);
  }, [elimPressTimestamps]);

  const elimStartNextRound = useCallback(async () => {
    setElimPressTimestamps({});
    setElimRound((prev) => prev + 1);
    setRoundStatus(RoundStatus.Active);
    for (const b of boxesRef.current) {
      if (!elimEliminatedIds.includes(b.id)) {
        await serialReceiver.unlockBox(b.id).catch(console.error);
        await serialReceiver.setColor(b.id, 0, 200, 0).catch(console.error);
      }
    }
  }, [elimEliminatedIds]);

  const startRound = useCallback(async () => {
    await elimStartNextRound();
  }, [elimStartNextRound]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Active) {
            const now = Date.now();
            setElimPressTimestamps((prev) => ({ ...prev, [payload.box_id]: now }));
            serialReceiver.lockBox(payload.box_id).catch(console.error);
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
    mode: OperatingMode.Elimination,
    roundStatus,
    elimPressTimestamps,
    setElimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    setElimWinnerId,
    startRound,
    elimEvaluate,
    elimStartNextRound,
    resetRound
  };
}
