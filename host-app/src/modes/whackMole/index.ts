import { useState, useRef, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus, RoundResult, RoundResultType } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface WhackMoleModeOptions {
  boxes: ButtonBox[];
}

export interface WhackMoleModeState {
  mode: OperatingMode.WhackMole;
  roundStatus: RoundStatus;
  roundResult: RoundResultType;
  moleBoxId: number | null;
  moleScore: number;
  moleMisses: number;
  moleScoreLimit: number;
  setMoleScoreLimit: (n: number) => void;
  moleTimeLimit: number;
  setMoleTimeLimit: (n: number) => void;
  moleInterval: number;
  setMoleInterval: (n: number) => void;
  moleTimeRemaining: number;
  startWhackMole: () => Promise<void>;
  startRound: () => Promise<void>;
  nextMole: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useWhackMoleMode({ boxes }: WhackMoleModeOptions): WhackMoleModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [moleBoxId, setMoleBoxId] = useState<number | null>(null);
  const [moleScore, setMoleScore] = useState<number>(0);
  const [moleMisses, setMoleMisses] = useState<number>(0);
  const [moleScoreLimit, setMoleScoreLimit] = useState<number>(10);
  const [moleTimeLimit, setMoleTimeLimit] = useState<number>(60);
  const [moleInterval, setMoleInterval] = useState<number>(2.0);
  const [moleTimeRemaining, setMoleTimeRemaining] = useState<number>(60);

  const moleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const molePerMoleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spawnMoleDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const moleIntervalRef = useRef(moleInterval);
  useEffect(() => {
    moleIntervalRef.current = moleInterval;
  }, [moleInterval]);

  const moleScoreLimitRef = useRef(moleScoreLimit);
  useEffect(() => {
    moleScoreLimitRef.current = moleScoreLimit;
  }, [moleScoreLimit]);

  const moleBoxIdRef = useRef(moleBoxId);
  useEffect(() => {
    moleBoxIdRef.current = moleBoxId;
  }, [moleBoxId]);

  const roundStatusRef = useRef(roundStatus);
  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const clearAllTimers = useCallback(() => {
    if (moleTimerRef.current) {
      clearInterval(moleTimerRef.current);
      moleTimerRef.current = null;
    }
    if (molePerMoleTimerRef.current) {
      clearTimeout(molePerMoleTimerRef.current);
      molePerMoleTimerRef.current = null;
    }
    if (spawnMoleDelayTimerRef.current) {
      clearTimeout(spawnMoleDelayTimerRef.current);
      spawnMoleDelayTimerRef.current = null;
    }
  }, []);

  const resetRound = useCallback(async () => {
    clearAllTimers();
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setMoleTimeRemaining(moleTimeLimit);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [moleTimeLimit, clearAllTimers]);

  const spawnMole = useCallback(async () => {
    if (roundStatusRef.current !== RoundStatus.Active) return;

    const candidateBoxes = boxesRef.current.filter((b) => !b.isLocked);
    if (candidateBoxes.length === 0) return;

    if (moleBoxIdRef.current !== null) {
      await serialReceiver.setColor(moleBoxIdRef.current, 0, 0, 0).catch(console.error);
    }

    const nextBox = candidateBoxes[Math.floor(Math.random() * candidateBoxes.length)];
    setMoleBoxId(nextBox.id);
    await serialReceiver.setColor(nextBox.id, 255, 100, 0).catch(console.error); // Vibrant Orange LED

    if (molePerMoleTimerRef.current) clearTimeout(molePerMoleTimerRef.current);
    molePerMoleTimerRef.current = setTimeout(async () => {
      setMoleMisses((prev) => prev + 1);
      setMoleBoxId(null);
      await serialReceiver.setColor(nextBox.id, 0, 0, 0).catch(console.error);
      if (roundStatusRef.current === RoundStatus.Active) {
        scheduleNextMole();
      }
    }, moleIntervalRef.current * 1000);
  }, []);

  const scheduleNextMole = useCallback(() => {
    if (spawnMoleDelayTimerRef.current) clearTimeout(spawnMoleDelayTimerRef.current);
    const delay = 500 + Math.random() * 4500;
    spawnMoleDelayTimerRef.current = setTimeout(() => {
      if (roundStatusRef.current === RoundStatus.Active) {
        spawnMole();
      }
    }, delay);
  }, [spawnMole]);

  const startWhackMole = useCallback(async () => {
    clearAllTimers();
    setMoleScore(0);
    setMoleMisses(0);
    setMoleBoxId(null);
    setRoundResult(null);
    setMoleTimeRemaining(moleTimeLimit);
    setRoundStatus(RoundStatus.Active);

    for (const b of boxesRef.current) {
      await serialReceiver.setColor(b.id, 0, 0, 0).catch(console.error);
      await serialReceiver.unlockBox(b.id).catch(console.error);
    }

    scheduleNextMole();

    if (moleTimeLimit > 0) {
      moleTimerRef.current = setInterval(() => {
        setMoleTimeRemaining((prev) => {
          if (prev <= 1) {
            clearAllTimers();
            setMoleBoxId(null);
            setRoundStatus(RoundStatus.Finished);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  }, [moleTimeLimit, clearAllTimers, scheduleNextMole]);

  const nextMole = useCallback(async () => {
    if (spawnMoleDelayTimerRef.current) clearTimeout(spawnMoleDelayTimerRef.current);
    await spawnMole();
  }, [spawnMole]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed && roundStatusRef.current === RoundStatus.Active) {
        if (moleBoxIdRef.current === payload.box_id) {
          const hitBoxId = payload.box_id;
          let reachedLimit = false;
          setMoleScore((prev) => {
            const nextScore = prev + 1;
            if (nextScore >= moleScoreLimitRef.current) {
              reachedLimit = true;
            }
            return nextScore;
          });
          setMoleBoxId(null);
          soundEngine.playSfx(SoundEffectType.Correct);
          serialReceiver.setColor(hitBoxId, 0, 255, 0).catch(console.error);
          if (molePerMoleTimerRef.current) clearTimeout(molePerMoleTimerRef.current);

          setTimeout(() => {
            serialReceiver.setColor(hitBoxId, 0, 0, 0).catch(console.error);
          }, 300);

          if (reachedLimit) {
            clearAllTimers();
            soundEngine.playSfx(SoundEffectType.RoundWin);
            setRoundResult(RoundResult.Success);
            setRoundStatus(RoundStatus.Finished);
          } else {
            scheduleNextMole();
          }
        }
      }
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      clearAllTimers();
      if (unlisten) unlisten();
    };
  }, [scheduleNextMole, clearAllTimers]);

  return {
    mode: OperatingMode.WhackMole,
    roundStatus,
    roundResult,
    moleBoxId,
    moleScore,
    moleMisses,
    moleScoreLimit,
    setMoleScoreLimit,
    moleTimeLimit,
    setMoleTimeLimit,
    moleInterval,
    setMoleInterval,
    moleTimeRemaining,
    startWhackMole,
    startRound: startWhackMole,
    nextMole,
    resetRound
  };
}
