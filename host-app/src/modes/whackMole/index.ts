import { useState, useRef, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus, RoundResult, RoundResultType } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface WhackMoleModeOptions {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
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

export function useWhackMoleMode({
  boxes,
  isMasterPaused = false,
}: WhackMoleModeOptions): WhackMoleModeState {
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
  const hitFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const moleScoreRef = useRef<number>(0);
  const moleTimeRemainingRef = useRef<number>(60);
  const moleIntervalRef = useRef(moleInterval);
  const moleScoreLimitRef = useRef(moleScoreLimit);
  const moleBoxIdRef = useRef<number | null>(moleBoxId);
  const roundStatusRef = useRef<RoundStatus>(roundStatus);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);
  const boxesRef = useRef(boxes);

  useEffect(() => {
    moleIntervalRef.current = moleInterval;
  }, [moleInterval]);

  useEffect(() => {
    moleScoreLimitRef.current = moleScoreLimit;
  }, [moleScoreLimit]);

  useEffect(() => {
    moleBoxIdRef.current = moleBoxId;
  }, [moleBoxId]);

  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const clearMoleSpawnTimers = useCallback(() => {
    if (molePerMoleTimerRef.current) {
      clearTimeout(molePerMoleTimerRef.current);
      molePerMoleTimerRef.current = null;
    }
    if (spawnMoleDelayTimerRef.current) {
      clearTimeout(spawnMoleDelayTimerRef.current);
      spawnMoleDelayTimerRef.current = null;
    }
    if (hitFlashTimerRef.current) {
      clearTimeout(hitFlashTimerRef.current);
      hitFlashTimerRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    if (moleTimerRef.current) {
      clearInterval(moleTimerRef.current);
      moleTimerRef.current = null;
    }
    clearMoleSpawnTimers();
  }, [clearMoleSpawnTimers]);

  const resetRound = useCallback(async () => {
    clearAllTimers();
    moleBoxIdRef.current = null;
    moleScoreRef.current = 0;
    moleTimeRemainingRef.current = moleTimeLimit;
    roundStatusRef.current = RoundStatus.Idle;
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setMoleTimeRemaining(moleTimeLimit);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.restoreStandby().catch(console.error);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [moleTimeLimit, clearAllTimers]);

  const scheduleNextMoleRef = useRef<() => void>(() => {});

  const spawnMole = useCallback(async () => {
    if (roundStatusRef.current !== RoundStatus.Active || isMasterPausedRef.current) return;

    const candidateBoxes = boxesRef.current.filter((b) => !b.isLocked && !b.isOffline);
    if (candidateBoxes.length === 0) return;

    if (moleBoxIdRef.current !== null) {
      await serialReceiver.setColor(moleBoxIdRef.current, 0, 0, 0).catch(console.error);
    }

    const nextBox = candidateBoxes[Math.floor(Math.random() * candidateBoxes.length)];
    moleBoxIdRef.current = nextBox.id;
    setMoleBoxId(nextBox.id);
    await serialReceiver.setColor(nextBox.id, 255, 100, 0).catch(console.error);

    if (molePerMoleTimerRef.current) clearTimeout(molePerMoleTimerRef.current);
    molePerMoleTimerRef.current = setTimeout(async () => {
      if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;
      moleBoxIdRef.current = null;
      setMoleMisses((prev) => prev + 1);
      setMoleBoxId(null);
      await serialReceiver.setColor(nextBox.id, 0, 0, 0).catch(console.error);
      if (roundStatusRef.current === RoundStatus.Active) {
        scheduleNextMoleRef.current();
      }
    }, moleIntervalRef.current * 1000);
  }, []);

  const scheduleNextMole = useCallback(() => {
    if (spawnMoleDelayTimerRef.current) clearTimeout(spawnMoleDelayTimerRef.current);
    if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;
    const delay = 500 + Math.random() * 4500;
    spawnMoleDelayTimerRef.current = setTimeout(() => {
      if (roundStatusRef.current === RoundStatus.Active && !isMasterPausedRef.current) {
        spawnMole();
      }
    }, delay);
  }, [spawnMole]);

  useEffect(() => {
    scheduleNextMoleRef.current = scheduleNextMole;
  }, [scheduleNextMole]);

  // Freeze/resume mole timers cleanly across PAUSE_ALL / RESUME_ALL (`FE-19`)
  useEffect(() => {
    const wasPaused = isMasterPausedRef.current;
    isMasterPausedRef.current = isMasterPaused;

    if (isMasterPaused && !wasPaused) {
      clearMoleSpawnTimers();
    } else if (!isMasterPaused && wasPaused && roundStatusRef.current === RoundStatus.Active) {
      if (moleBoxIdRef.current !== null) {
        const activeId = moleBoxIdRef.current;
        molePerMoleTimerRef.current = setTimeout(async () => {
          if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;
          moleBoxIdRef.current = null;
          setMoleMisses((prev) => prev + 1);
          setMoleBoxId(null);
          await serialReceiver.setColor(activeId, 0, 0, 0).catch(console.error);
          if (roundStatusRef.current === RoundStatus.Active) {
            scheduleNextMoleRef.current();
          }
        }, moleIntervalRef.current * 1000);
      } else {
        scheduleNextMoleRef.current();
      }
    }
  }, [isMasterPaused, clearMoleSpawnTimers]);

  const startWhackMole = useCallback(async () => {
    clearAllTimers();
    moleScoreRef.current = 0;
    moleBoxIdRef.current = null;
    moleTimeRemainingRef.current = moleTimeLimit;
    roundStatusRef.current = RoundStatus.Active;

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
        if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;
        const nextRemaining = moleTimeRemainingRef.current - 1;
        if (nextRemaining <= 0) {
          moleTimeRemainingRef.current = 0;
          moleBoxIdRef.current = null;
          roundStatusRef.current = RoundStatus.Finished;
          clearAllTimers();
          setMoleTimeRemaining(0);
          setMoleBoxId(null);
          setRoundStatus(RoundStatus.Finished);
        } else {
          moleTimeRemainingRef.current = nextRemaining;
          setMoleTimeRemaining(nextRemaining);
        }
      }, 1000);
    }
  }, [moleTimeLimit, clearAllTimers, scheduleNextMole]);

  const nextMole = useCallback(async () => {
    if (isMasterPausedRef.current) return;
    if (spawnMoleDelayTimerRef.current) clearTimeout(spawnMoleDelayTimerRef.current);
    await spawnMole();
  }, [spawnMole]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status !== BoxEventStatus.Pressed) return;
        if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;

        if (moleBoxIdRef.current === payload.box_id) {
          const hitBoxId = payload.box_id;
          moleBoxIdRef.current = null;
          const nextScore = moleScoreRef.current + 1;
          moleScoreRef.current = nextScore;
          const limit = moleScoreLimitRef.current;
          const reachedLimit = limit > 0 && nextScore >= limit;

          setMoleBoxId(null);
          setMoleScore(nextScore);

          if (molePerMoleTimerRef.current) {
            clearTimeout(molePerMoleTimerRef.current);
            molePerMoleTimerRef.current = null;
          }

          soundEngine.playSfx(SoundEffectType.Correct);
          serialReceiver.setColor(hitBoxId, 0, 255, 0).catch(console.error);

          hitFlashTimerRef.current = setTimeout(() => {
            if (!isMasterPausedRef.current) {
              serialReceiver.setColor(hitBoxId, 0, 0, 0).catch(console.error);
            }
          }, 300);

          if (reachedLimit) {
            roundStatusRef.current = RoundStatus.Finished;
            clearAllTimers();
            soundEngine.playSfx(SoundEffectType.RoundWin);
            setRoundResult(RoundResult.Success);
            setRoundStatus(RoundStatus.Finished);
          } else {
            scheduleNextMole();
          }
        }
      })
      .then((unsub) => {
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
    resetRound,
  };
}
