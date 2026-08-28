import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface PressAllModeOptions {
  boxes: ButtonBox[];
}

export interface PressAllModeState {
  mode: OperatingMode.PressAll;
  roundStatus: RoundStatus;
  timers: Record<number, number>;
  excludedBoxIds: number[];
  excludeBoxFromRound: (boxId: number) => void;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function usePressAllMode({ boxes }: PressAllModeOptions): PressAllModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [timers, setTimers] = useState<Record<number, number>>({});
  const [excludedBoxIds, setExcludedBoxIds] = useState<number[]>([]);
  const startTimeRef = useRef<number | null>(null);
  const pressedBoxesRef = useRef<Set<number>>(new Set());
  const excludedBoxIdsRef = useRef<Set<number>>(new Set());

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;

    // Check if offline/excluded change allows active round to finish
    if (roundStatus === RoundStatus.Active && pressedBoxesRef.current.size > 0) {
      const activeUnpressed = boxes.filter(
        (b) => !b.isOffline && !excludedBoxIdsRef.current.has(b.id) && !pressedBoxesRef.current.has(b.id)
      );
      if (activeUnpressed.length === 0) {
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setRoundStatus(RoundStatus.AllPressed);
      }
    }
  }, [boxes, roundStatus]);

  const excludeBoxFromRound = useCallback((boxId: number) => {
    setExcludedBoxIds((prev) => {
      if (prev.includes(boxId)) return prev;
      const next = [...prev, boxId];
      excludedBoxIdsRef.current.add(boxId);
      return next;
    });

    if (roundStatus === RoundStatus.Active) {
      const activeUnpressed = boxesRef.current.filter(
        (b) => b.id !== boxId && !b.isOffline && !excludedBoxIdsRef.current.has(b.id) && !pressedBoxesRef.current.has(b.id)
      );
      if (activeUnpressed.length === 0 && pressedBoxesRef.current.size > 0) {
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setRoundStatus(RoundStatus.AllPressed);
      }
    }
  }, [roundStatus]);

  const startRound = useCallback(async () => {
    setTimers({});
    pressedBoxesRef.current.clear();
    setExcludedBoxIds([]);
    excludedBoxIdsRef.current.clear();
    startTimeRef.current = Date.now();
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setTimers({});
    pressedBoxesRef.current.clear();
    setExcludedBoxIds([]);
    excludedBoxIdsRef.current.clear();
    startTimeRef.current = null;
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  // Live timer tick during active round
  useEffect(() => {
    if (roundStatus !== RoundStatus.Active || !startTimeRef.current) return;
    const interval = setInterval(() => {
      if (!startTimeRef.current) return;
      const elapsed = Date.now() - startTimeRef.current;
      setTimers((prev) => {
        const next = { ...prev };
        boxesRef.current.forEach((b) => {
          if (!pressedBoxesRef.current.has(b.id)) {
            next[b.id] = elapsed;
          }
        });
        return next;
      });
    }, 50);
    return () => clearInterval(interval);
  }, [roundStatus]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Active) {
            const pressTime = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
            pressedBoxesRef.current.add(payload.box_id);
            setTimers((prev) => ({ ...prev, [payload.box_id]: pressTime }));
            serialReceiver.lockBox(payload.box_id).catch(console.error);

            // Filter out offline and excluded boxes
            const remainingUnpressed = boxesRef.current.filter(
              (b) =>
                b.id !== payload.box_id &&
                !b.isOffline &&
                !excludedBoxIdsRef.current.has(b.id) &&
                !b.isLocked &&
                !pressedBoxesRef.current.has(b.id)
            );
            if (remainingUnpressed.length === 0) {
              soundEngine.playSfx(SoundEffectType.RoundWin);
              return RoundStatus.AllPressed;
            } else {
              soundEngine.playSfx(SoundEffectType.Buzzer);
            }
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
    mode: OperatingMode.PressAll,
    roundStatus,
    timers,
    excludedBoxIds,
    excludeBoxFromRound,
    startRound,
    resetRound
  };
}

