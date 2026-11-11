import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface PressAllModeOptions {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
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

export function usePressAllMode({ boxes, isMasterPaused = false }: PressAllModeOptions): PressAllModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [timers, setTimers] = useState<Record<number, number>>({});
  const [excludedBoxIds, setExcludedBoxIds] = useState<number[]>([]);

  const startTimeRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const roundStatusRef = useRef<RoundStatus>(RoundStatus.Idle);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);
  const pressedBoxesRef = useRef<Set<number>>(new Set());
  const excludedBoxIdsRef = useRef<Set<number>>(new Set());
  const boxesRef = useRef(boxes);

  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  useEffect(() => {
    if (isMasterPaused && !isMasterPausedRef.current) {
      pausedAtRef.current = Date.now();
    } else if (!isMasterPaused && isMasterPausedRef.current && pausedAtRef.current && startTimeRef.current) {
      startTimeRef.current += Date.now() - pausedAtRef.current;
      pausedAtRef.current = null;
    }
    isMasterPausedRef.current = isMasterPaused;
  }, [isMasterPaused]);

  useEffect(() => {
    boxesRef.current = boxes;

    if (roundStatusRef.current === RoundStatus.Active && pressedBoxesRef.current.size > 0) {
      const activeUnpressed = boxes.filter(
        (b) => !b.isOffline && !excludedBoxIdsRef.current.has(b.id) && !pressedBoxesRef.current.has(b.id)
      );
      if (activeUnpressed.length === 0) {
        roundStatusRef.current = RoundStatus.AllPressed;
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setRoundStatus(RoundStatus.AllPressed);
      }
    }
  }, [boxes]);

  const excludeBoxFromRound = useCallback((boxId: number) => {
    if (excludedBoxIdsRef.current.has(boxId)) return;
    excludedBoxIdsRef.current.add(boxId);
    setExcludedBoxIds((prev) => (prev.includes(boxId) ? prev : [...prev, boxId]));

    if (roundStatusRef.current === RoundStatus.Active) {
      const activeUnpressed = boxesRef.current.filter(
        (b) =>
          b.id !== boxId &&
          !b.isOffline &&
          !excludedBoxIdsRef.current.has(b.id) &&
          !pressedBoxesRef.current.has(b.id)
      );
      if (activeUnpressed.length === 0 && pressedBoxesRef.current.size > 0) {
        roundStatusRef.current = RoundStatus.AllPressed;
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setRoundStatus(RoundStatus.AllPressed);
      }
    }
  }, []);

  const startRound = useCallback(async () => {
    setTimers({});
    pressedBoxesRef.current.clear();
    excludedBoxIdsRef.current.clear();
    setExcludedBoxIds([]);
    startTimeRef.current = Date.now();
    pausedAtRef.current = null;
    roundStatusRef.current = RoundStatus.Active;
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setTimers({});
    pressedBoxesRef.current.clear();
    excludedBoxIdsRef.current.clear();
    setExcludedBoxIds([]);
    startTimeRef.current = null;
    pausedAtRef.current = null;
    roundStatusRef.current = RoundStatus.Idle;
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  useEffect(() => {
    if (roundStatus !== RoundStatus.Active || isMasterPaused || !startTimeRef.current) return;
    const interval = setInterval(() => {
      if (!startTimeRef.current || isMasterPausedRef.current) return;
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
  }, [roundStatus, isMasterPaused]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status !== BoxEventStatus.Pressed) return;
        if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;
        if (pressedBoxesRef.current.has(payload.box_id) || excludedBoxIdsRef.current.has(payload.box_id)) {
          return;
        }

        const pressTime = startTimeRef.current ? Math.max(0, Date.now() - startTimeRef.current) : 0;
        pressedBoxesRef.current.add(payload.box_id);
        setTimers((prev) => ({ ...prev, [payload.box_id]: pressTime }));
        serialReceiver.lockBox(payload.box_id).catch(console.error);

        const remainingUnpressed = boxesRef.current.filter(
          (b) =>
            b.id !== payload.box_id &&
            !b.isOffline &&
            !excludedBoxIdsRef.current.has(b.id) &&
            !b.isLocked &&
            !pressedBoxesRef.current.has(b.id)
        );

        if (remainingUnpressed.length === 0) {
          roundStatusRef.current = RoundStatus.AllPressed;
          soundEngine.playSfx(SoundEffectType.RoundWin);
          setRoundStatus(RoundStatus.AllPressed);
        } else {
          soundEngine.playSfx(SoundEffectType.Buzzer);
        }
      })
      .then((unsub) => {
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
    resetRound,
  };
}
