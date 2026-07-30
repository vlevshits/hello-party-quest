import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType, BoxEventStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

const COLOR_PALETTE = [
  "#FF0000", // Red
  "#00FF00", // Green
  "#0000FF", // Blue
  "#FFFF00", // Yellow
  "#FF00FF", // Magenta
  "#00FFFF", // Cyan
  "#FF8000", // Orange
  "#8000FF", // Purple
];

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
  boxColors: Record<number, string>;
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
  const [boxColors, setBoxColors] = useState<Record<number, string>>({});
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const targetBoxIdRef = useRef(targetBoxId);
  useEffect(() => {
    targetBoxIdRef.current = targetBoxId;
  }, [targetBoxId]);

  const assignPaletteAndPickTarget = useCallback(async () => {
    const list = boxesRef.current;
    const shuffled = [...COLOR_PALETTE].sort(() => 0.5 - Math.random());
    const newBoxColors: Record<number, string> = {};

    if (list.length === 0) {
      // Fallback for test mode or before device pairing
      newBoxColors[1] = shuffled[0];
      setBoxColors(newBoxColors);
      setTargetBoxId(1);
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const color = shuffled[i % shuffled.length];
      newBoxColors[list[i].id] = color;
      await serialReceiver.setHexColor(list[i].id, color).catch(console.error);
    }

    setBoxColors(newBoxColors);
    const boxIds = Object.keys(newBoxColors).map(Number);
    const randomTarget = boxIds[Math.floor(Math.random() * boxIds.length)];
    setTargetBoxId(randomTarget);
  }, []);

  const startRound = useCallback(async () => {
    await assignPaletteAndPickTarget();
    setWinnerId(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, [assignPaletteAndPickTarget]);

  const nextRound = useCallback(async () => {
    await startRound();
  }, [startRound]);

  const successRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Finished);
    setRoundResult(RoundResult.Success);
    await serialReceiver.lockAll().catch(console.error);
  }, []);

  const skipRound = useCallback(async () => {
    await assignPaletteAndPickTarget();
    setWinnerId(null);
    setRoundResult(null);
    await serialReceiver.unlockAll().catch(console.error);
  }, [assignPaletteAndPickTarget]);

  const resetRound = useCallback(async () => {
    setTargetBoxId(null);
    setRoundResult(null);
    setWinnerId(null);
    setBoxColors({});
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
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
    boxColors,
    roundResult,
    setRoundResult,
    startRound,
    nextRound,
    successRound,
    skipRound,
    resetRound
  };
}
