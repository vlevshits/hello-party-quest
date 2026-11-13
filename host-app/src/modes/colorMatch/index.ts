import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType, BoxEventStatus } from "../types";
import { SoundEffectType, StorageKey } from "../../types/enums";
import { DEFAULT_TARGET_COLOR_HEX } from "../config";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { getActivePaletteColors } from "../../data/palettes";

export interface ColorMatchModeOptions {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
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
  roundsLimit: number;
  setRoundsLimit: (n: number) => void;
  autoNextDelay: number;
  setAutoNextDelay: (n: number) => void;
  currentRound: number;
  score: number;
  misses: number;
  startRound: () => Promise<void>;
  nextRound: () => Promise<void>;
  successRound: () => Promise<void>;
  skipRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useColorMatchMode({
  boxes,
  isMasterPaused = false,
}: ColorMatchModeOptions): ColorMatchModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [targetBoxId, setTargetBoxId] = useState<number | null>(null);
  const [boxColors, setBoxColors] = useState<Record<number, string>>({});
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [roundsLimit, setRoundsLimit] = useState<number>(5);
  const [autoNextDelay, setAutoNextDelay] = useState<number>(1.5);
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);

  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deferredNextRoundRef = useRef<boolean>(false);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const targetBoxIdRef = useRef(targetBoxId);
  useEffect(() => {
    targetBoxIdRef.current = targetBoxId;
  }, [targetBoxId]);

  const roundsLimitRef = useRef(roundsLimit);
  useEffect(() => {
    roundsLimitRef.current = roundsLimit;
  }, [roundsLimit]);

  const autoNextDelayRef = useRef(autoNextDelay);
  useEffect(() => {
    autoNextDelayRef.current = autoNextDelay;
  }, [autoNextDelay]);

  const currentRoundRef = useRef(currentRound);
  useEffect(() => {
    currentRoundRef.current = currentRound;
  }, [currentRound]);

  const roundStatusRef = useRef(roundStatus);
  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  const clearAutoTimer = useCallback(() => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    deferredNextRoundRef.current = false;
  }, []);

  const assignPaletteAndPickTarget = useCallback(async () => {
    const list = boxesRef.current;
    const activePaletteColors = getActivePaletteColors(
      typeof window !== "undefined" ? localStorage.getItem(StorageKey.SelectedPalette) : null
    );
    const shuffled = [...activePaletteColors].sort(() => 0.5 - Math.random());
    const newBoxColors: Record<number, string> = {};

    if (list.length === 0) {
      newBoxColors[1] = shuffled[0] || DEFAULT_TARGET_COLOR_HEX;
      setBoxColors(newBoxColors);
      setTargetBoxId(1);
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const color = shuffled[i % shuffled.length];
      newBoxColors[list[i].id] = color;
      if (!isMasterPausedRef.current) {
        await serialReceiver.setHexColor(list[i].id, color).catch(console.error);
      }
    }

    setBoxColors(newBoxColors);
    const boxIds = Object.keys(newBoxColors).map(Number);
    const randomTarget = boxIds[Math.floor(Math.random() * boxIds.length)];
    setTargetBoxId(randomTarget);
  }, []);

  const proceedToNextRound = useCallback(async () => {
    if (isMasterPausedRef.current) {
      deferredNextRoundRef.current = true;
      return;
    }
    clearAutoTimer();
    const nextRoundIndex = currentRoundRef.current + 1;
    if (nextRoundIndex > roundsLimitRef.current) {
      roundStatusRef.current = RoundStatus.Finished;
      setRoundStatus(RoundStatus.Finished);
      return;
    }

    currentRoundRef.current = nextRoundIndex;
    setCurrentRound(nextRoundIndex);
    setWinnerId(null);
    setRoundResult(null);
    await assignPaletteAndPickTarget();
    roundStatusRef.current = RoundStatus.Active;
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, [assignPaletteAndPickTarget, clearAutoTimer]);

  // Resume deferred round transition cleanly after PAUSE_ALL lifts (`FE-19`)
  useEffect(() => {
    const wasPaused = isMasterPausedRef.current;
    isMasterPausedRef.current = isMasterPaused;
    if (!isMasterPaused && wasPaused && deferredNextRoundRef.current) {
      deferredNextRoundRef.current = false;
      proceedToNextRound();
    }
  }, [isMasterPaused, proceedToNextRound]);

  const startRound = useCallback(async () => {
    clearAutoTimer();
    setScore(0);
    setMisses(0);
    currentRoundRef.current = 1;
    setCurrentRound(1);
    await assignPaletteAndPickTarget();
    setWinnerId(null);
    setRoundResult(null);
    roundStatusRef.current = RoundStatus.Active;
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, [assignPaletteAndPickTarget, clearAutoTimer]);

  const nextRound = useCallback(async () => {
    await proceedToNextRound();
  }, [proceedToNextRound]);

  const successRound = useCallback(async () => {
    soundEngine.playSfx(SoundEffectType.RoundWin);
    roundStatusRef.current = RoundStatus.Finished;
    setRoundStatus(RoundStatus.Finished);
    setRoundResult(RoundResult.Success);
    await serialReceiver.lockAll().catch(console.error);
  }, []);

  const skipRound = useCallback(async () => {
    clearAutoTimer();
    if (currentRoundRef.current >= roundsLimitRef.current) {
      roundStatusRef.current = RoundStatus.Finished;
      setRoundStatus(RoundStatus.Finished);
    } else {
      await proceedToNextRound();
    }
  }, [clearAutoTimer, proceedToNextRound]);

  const resetRound = useCallback(async () => {
    clearAutoTimer();
    setTargetBoxId(null);
    setRoundResult(null);
    setWinnerId(null);
    setBoxColors({});
    currentRoundRef.current = 0;
    setCurrentRound(0);
    setScore(0);
    setMisses(0);
    roundStatusRef.current = RoundStatus.Idle;
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.restoreStandby().catch(console.error);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [clearAutoTimer]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status !== BoxEventStatus.Pressed) return;
        if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;

        const target = targetBoxIdRef.current;
        const isCorrect = target !== null && payload.box_id === target;
        roundStatusRef.current = RoundStatus.Finished;
        setWinnerId(payload.box_id);
        setRoundResult(isCorrect ? RoundResult.Success : RoundResult.Failed);

        if (isCorrect) {
          soundEngine.playSfx(SoundEffectType.Correct);
          setScore((prev) => prev + 1);
        } else {
          soundEngine.playSfx(SoundEffectType.Incorrect);
          setMisses((prev) => prev + 1);
        }

        serialReceiver.lockAll().catch(console.error);

        const isFinalRound = currentRoundRef.current >= roundsLimitRef.current;
        setRoundStatus(RoundStatus.Finished);

        if (!isFinalRound) {
          clearAutoTimer();
          autoNextTimerRef.current = setTimeout(() => {
            proceedToNextRound();
          }, autoNextDelayRef.current * 1000);
        }
      })
      .then((unsub) => {
        unlisten = unsub;
      });

    return () => {
      clearAutoTimer();
      if (unlisten) unlisten();
    };
  }, [clearAutoTimer, proceedToNextRound]);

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
    roundsLimit,
    setRoundsLimit,
    autoNextDelay,
    setAutoNextDelay,
    currentRound,
    score,
    misses,
    startRound,
    nextRound,
    successRound,
    skipRound,
    resetRound,
  };
}
