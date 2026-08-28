import { useState, useRef, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus, FastestFingerPhase } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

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
  excludedBoxIds: number[];
  excludeBoxFromRound: (boxId: number) => void;
  startRound: () => Promise<void>;
  elimEvaluate: () => Promise<void>;
  elimStartNextRound: () => Promise<void>;
  resetRound: () => Promise<void>;
  timers: Record<number, number>;
  ffPhase: FastestFingerPhase;
}

export function useEliminationMode({ boxes }: EliminationModeOptions): EliminationModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [elimPhase, setElimPhase] = useState<FastestFingerPhase>(FastestFingerPhase.Idle);
  const [elimPressTimestamps, setElimPressTimestamps] = useState<Record<number, number>>({});
  const [elimEliminatedIds, setElimEliminatedIds] = useState<number[]>([]);
  const [elimRound, setElimRound] = useState<number>(0);
  const [elimWinnerId, setElimWinnerId] = useState<number | null>(null);
  const [timers, setTimers] = useState<Record<number, number>>({});
  const [excludedBoxIds, setExcludedBoxIds] = useState<number[]>([]);

  const elimGoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elimGoStartRef = useRef<number>(0);
  const stoppedTimersRef = useRef<Record<number, number>>({});
  const excludedBoxIdsRef = useRef<Set<number>>(new Set());

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const elimEliminatedIdsRef = useRef(elimEliminatedIds);
  useEffect(() => {
    elimEliminatedIdsRef.current = elimEliminatedIds;
  }, [elimEliminatedIds]);

  const clearAllTimers = useCallback(() => {
    if (elimGoTimerRef.current) {
      clearTimeout(elimGoTimerRef.current);
      elimGoTimerRef.current = null;
    }
    if (tickerIntervalRef.current) {
      clearInterval(tickerIntervalRef.current);
      tickerIntervalRef.current = null;
    }
  }, []);

  const resetRound = useCallback(async () => {
    clearAllTimers();
    stoppedTimersRef.current = {};
    setElimPressTimestamps({});
    setTimers({});
    setElimEliminatedIds([]);
    setExcludedBoxIds([]);
    excludedBoxIdsRef.current.clear();
    setElimRound(0);
    setElimWinnerId(null);
    setElimPhase(FastestFingerPhase.Idle);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [clearAllTimers]);

  const evaluateSlowestAndEliminate = useCallback(
    async (currentTimers: Record<number, number>, currentEliminated: number[]) => {
      const activeBoxes = boxesRef.current.filter(
        (b) => !b.isOffline && !currentEliminated.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
      );
      if (activeBoxes.length <= 1) {
        if (activeBoxes.length === 1) {
          soundEngine.playSfx(SoundEffectType.RoundWin);
          setElimWinnerId(activeBoxes[0].id);
        }
        return;
      }

      const pressEntries = activeBoxes.map((b) => ({
        id: b.id,
        ms: currentTimers[b.id] !== undefined ? currentTimers[b.id] : 999999
      }));

      pressEntries.sort((a, b) => b.ms - a.ms);

      const slowestId = pressEntries[0].id;
      const newEliminated = [...currentEliminated, slowestId];
      setElimEliminatedIds(newEliminated);

      soundEngine.playSfx(SoundEffectType.Incorrect);
      await serialReceiver.lockBox(slowestId).catch(console.error);
      await serialReceiver.setColor(slowestId, 255, 0, 0).catch(console.error);

      const remainingActive = boxesRef.current.filter(
        (b) => !b.isOffline && !newEliminated.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
      );
      if (remainingActive.length === 1) {
        const winnerId = remainingActive[0].id;
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setElimWinnerId(winnerId);
        await serialReceiver.unlockBox(winnerId).catch(console.error);
        await serialReceiver.setColor(winnerId, 0, 255, 0).catch(console.error);
      }
    },
    []
  );

  const excludeBoxFromRound = useCallback((boxId: number) => {
    setExcludedBoxIds((prev) => {
      if (prev.includes(boxId)) return prev;
      const next = [...prev, boxId];
      excludedBoxIdsRef.current.add(boxId);
      return next;
    });

    const activeBoxes = boxesRef.current.filter(
      (b) => !b.isOffline && !elimEliminatedIdsRef.current.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
    );
    if (activeBoxes.length <= 1) {
      if (activeBoxes.length === 1) {
        setElimWinnerId(activeBoxes[0].id);
      }
      setRoundStatus(RoundStatus.Finished);
    }
  }, []);

  const elimEvaluate = useCallback(async () => {
    await evaluateSlowestAndEliminate(stoppedTimersRef.current, elimEliminatedIdsRef.current);
  }, [evaluateSlowestAndEliminate]);

  const elimStartNextRound = useCallback(async () => {
    clearAllTimers();
    stoppedTimersRef.current = {};

    const activeBoxes = boxesRef.current.filter(
      (b) => !b.isOffline && !elimEliminatedIdsRef.current.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
    );
    if (activeBoxes.length <= 1) {
      if (activeBoxes.length === 1) {
        setElimWinnerId(activeBoxes[0].id);
      }
      return;
    }

    setElimPressTimestamps({});
    setTimers({});
    setElimRound((prev) => (prev === 0 ? 1 : prev + 1));
    setElimPhase(FastestFingerPhase.Waiting);
    setRoundStatus(RoundStatus.Waiting);

    for (const b of boxesRef.current) {
      if (elimEliminatedIdsRef.current.includes(b.id) || excludedBoxIdsRef.current.has(b.id)) {
        await serialReceiver.lockBox(b.id).catch(console.error);
        await serialReceiver.setColor(b.id, 255, 0, 0).catch(console.error);
      } else {
        await serialReceiver.setColor(b.id, 255, 0, 0).catch(console.error);
        await serialReceiver.unlockBox(b.id).catch(console.error);
      }
    }

    const delay = 1500 + Math.random() * 3500;
    elimGoTimerRef.current = setTimeout(async () => {
      setElimPhase(FastestFingerPhase.Active);
      setRoundStatus(RoundStatus.Active);
      soundEngine.playSfx(SoundEffectType.FalseStart);
      const startTime = Date.now();
      elimGoStartRef.current = startTime;

      const currentActive = boxesRef.current.filter(
        (b) => !elimEliminatedIdsRef.current.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
      );

      for (const b of currentActive) {
        await serialReceiver.setColor(b.id, 0, 255, 0).catch(console.error);
      }

      tickerIntervalRef.current = setInterval(() => {
        const now = Date.now();
        const curActive = boxesRef.current.filter(
          (b) => !elimEliminatedIdsRef.current.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
        );
        const stopped = stoppedTimersRef.current;
        const newTimers: Record<number, number> = {};

        for (const b of curActive) {
          if (stopped[b.id] !== undefined) {
            newTimers[b.id] = stopped[b.id];
          } else {
            newTimers[b.id] = Math.max(0, now - startTime);
          }
        }
        setTimers(newTimers);
        setElimPressTimestamps(newTimers);
      }, 30);
    }, delay);
  }, [clearAllTimers]);

  const startRound = useCallback(async () => {
    await elimStartNextRound();
  }, [elimStartNextRound]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          const currentEliminated = elimEliminatedIdsRef.current;
          if (currentEliminated.includes(payload.box_id) || excludedBoxIdsRef.current.has(payload.box_id)) {
            return prevStatus;
          }

          if (prevStatus === RoundStatus.Waiting) {
            const penaltyMs = 999999;
            stoppedTimersRef.current[payload.box_id] = penaltyMs;
            setTimers((prev) => ({ ...prev, [payload.box_id]: penaltyMs }));
            setElimPressTimestamps((prev) => ({ ...prev, [payload.box_id]: penaltyMs }));
            serialReceiver.lockBox(payload.box_id).catch(console.error);

            const activeBoxes = boxesRef.current.filter(
              (b) => !b.isOffline && !currentEliminated.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
            );
            const allFinished = activeBoxes.every((b) => stoppedTimersRef.current[b.id] !== undefined);
            if (allFinished && activeBoxes.length > 0) {
              if (tickerIntervalRef.current) {
                clearInterval(tickerIntervalRef.current);
                tickerIntervalRef.current = null;
              }
              setElimPhase(FastestFingerPhase.Finished);
              evaluateSlowestAndEliminate(stoppedTimersRef.current, currentEliminated).catch(console.error);
              return RoundStatus.Finished;
            }

            return prevStatus;
          } else if (prevStatus === RoundStatus.Active) {
            if (stoppedTimersRef.current[payload.box_id] !== undefined) {
              return prevStatus;
            }

            soundEngine.playSfx(SoundEffectType.Buzzer);
            const elapsed = elimGoStartRef.current > 0 ? Date.now() - elimGoStartRef.current : 0;
            stoppedTimersRef.current[payload.box_id] = elapsed;

            serialReceiver.lockBox(payload.box_id).catch(console.error);

            setTimers((prev) => ({ ...prev, [payload.box_id]: elapsed }));
            setElimPressTimestamps((prev) => ({ ...prev, [payload.box_id]: elapsed }));

            const activeBoxes = boxesRef.current.filter(
              (b) => !b.isOffline && !currentEliminated.includes(b.id) && !excludedBoxIdsRef.current.has(b.id)
            );
            const allFinished = activeBoxes.every((b) => stoppedTimersRef.current[b.id] !== undefined);

            if (allFinished && activeBoxes.length > 0) {
              if (tickerIntervalRef.current) {
                clearInterval(tickerIntervalRef.current);
                tickerIntervalRef.current = null;
              }
              setElimPhase(FastestFingerPhase.Finished);
              evaluateSlowestAndEliminate(stoppedTimersRef.current, currentEliminated).catch(console.error);
              return RoundStatus.Finished;
            }
          }
          return prevStatus;
        });

      }
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      clearAllTimers();
      if (unlisten) unlisten();
    };
  }, [clearAllTimers, evaluateSlowestAndEliminate]);

  return {
    mode: OperatingMode.Elimination,
    roundStatus,
    elimPressTimestamps,
    setElimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    setElimWinnerId,
    excludedBoxIds,
    excludeBoxFromRound,
    startRound,
    elimEvaluate,
    elimStartNextRound,
    resetRound,
    timers,
    ffPhase: elimPhase
  };
}
