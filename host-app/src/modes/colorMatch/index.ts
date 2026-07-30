import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType, BoxEventStatus } from "../types";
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
  nextRound: () => Promise<void>;
  successRound: () => Promise<void>;
  skipRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useColorMatchMode({ boxes }: ColorMatchModeOptions): ColorMatchModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [targetBoxId, setTargetBoxId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const targetBoxIdRef = useRef(targetBoxId);
  useEffect(() => {
    targetBoxIdRef.current = targetBoxId;
  }, [targetBoxId]);

  const pickRandomTarget = useCallback(() => {
    const list = boxesRef.current;
    if (list.length === 0) return null;
    const randomIndex = Math.floor(Math.random() * list.length);
    return list[randomIndex].id;
  }, []);

  const startRound = useCallback(async () => {
    const newTarget = pickRandomTarget();
    setTargetBoxId(newTarget);
    setWinnerId(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, [pickRandomTarget]);

  const nextRound = useCallback(async () => {
    await startRound();
  }, [startRound]);

  const successRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Finished);
    setRoundResult(RoundResult.Success);
    await serialReceiver.lockAll().catch(console.error);
  }, []);

  const skipRound = useCallback(async () => {
    const newTarget = pickRandomTarget();
    setTargetBoxId(newTarget);
    setWinnerId(null);
    setRoundResult(null);
    await serialReceiver.unlockAll().catch(console.error);
  }, [pickRandomTarget]);

  const resetRound = useCallback(async () => {
    setTargetBoxId(null);
    setRoundResult(null);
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
            const target = targetBoxIdRef.current;
            const isCorrect = target !== null && payload.box_id === target;
            setWinnerId(payload.box_id);
            setRoundResult(isCorrect ? RoundResult.Success : RoundResult.Failed);
            serialReceiver.lockAll().catch(console.error);
            return RoundStatus.Finished;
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
    mode: OperatingMode.ColorMatch,
    roundStatus,
    winnerId,
    setWinnerId,
    targetBoxId,
    setTargetBoxId,
    roundResult,
    setRoundResult,
    startRound,
    nextRound,
    successRound,
    skipRound,
    resetRound
  };
}
