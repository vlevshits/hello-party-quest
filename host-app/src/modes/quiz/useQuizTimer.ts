import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "@/hooks/infra/useLatest";
import { computeRemainingTimerMs } from "./engine";

export interface UseQuizTimerOptions {
  onExpire?: () => void;
}

export interface QuizTimerState {
  timerDurationMs: number;
  timerRemainingMs: number;
  timerAnchorAt: number | null;
  displayRemainingMs: number;
  isTimerRunning: boolean;
  configureForSlide: (durationMs: number, options?: { autoStart?: boolean }) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  addTime: (deltaMs: number) => void;
  clear: () => void;
}

/**
 * Monotonic anchor-based countdown timer for Mode 11 Quiz (`§3 Decision 6`).
 * Never places `displayRemainingMs` inside effect dependencies.
 */
export function useQuizTimer({ onExpire }: UseQuizTimerOptions = {}): QuizTimerState {
  const [timerDurationMs, setTimerDurationMs] = useState(0);
  const [timerRemainingMs, setTimerRemainingMs] = useState(0);
  const [timerAnchorAt, setTimerAnchorAt] = useState<number | null>(null);
  const [displayRemainingMs, setDisplayRemainingMs] = useState(0);

  const durationRef = useLatest(timerDurationMs);
  const remainingRef = useLatest(timerRemainingMs);
  const anchorRef = useLatest(timerAnchorAt);
  const onExpireRef = useLatest(onExpire);
  const expiredFiredRef = useRef(false);

  useEffect(() => {
    if (timerAnchorAt === null || timerDurationMs <= 0) {
      setDisplayRemainingMs(timerRemainingMs);
      return;
    }

    const tick = () => {
      const rem = computeRemainingTimerMs(
        remainingRef.current,
        anchorRef.current,
        Date.now()
      );
      setDisplayRemainingMs(rem);
      if (rem <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        setTimerAnchorAt(null);
        setTimerRemainingMs(0);
        onExpireRef.current?.();
      }
    };

    tick();
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [timerAnchorAt, timerDurationMs, timerRemainingMs, remainingRef, anchorRef, onExpireRef]);

  const configureForSlide = useCallback(
    (durationMs: number, options?: { autoStart?: boolean }) => {
      const safeMs = Math.max(0, Math.trunc(durationMs));
      const nextAnchor = options?.autoStart && safeMs > 0 ? Date.now() : null;
      expiredFiredRef.current = false;
      durationRef.current = safeMs;
      remainingRef.current = safeMs;
      anchorRef.current = nextAnchor;
      setTimerAnchorAt(nextAnchor);
      setTimerDurationMs(safeMs);
      setTimerRemainingMs(safeMs);
      setDisplayRemainingMs(safeMs);
    },
    [durationRef, remainingRef, anchorRef]
  );

  const start = useCallback(() => {
    const dur = durationRef.current;
    const rem = remainingRef.current;
    if (dur <= 0 || rem <= 0 || anchorRef.current !== null) return;
    expiredFiredRef.current = false;
    setTimerAnchorAt(Date.now());
  }, [durationRef, remainingRef, anchorRef]);

  const pause = useCallback(() => {
    const anchor = anchorRef.current;
    if (anchor === null) return;
    const rem = computeRemainingTimerMs(remainingRef.current, anchor, Date.now());
    setTimerAnchorAt(null);
    setTimerRemainingMs(rem);
    setDisplayRemainingMs(rem);
  }, [anchorRef, remainingRef]);

  const reset = useCallback(() => {
    const dur = durationRef.current;
    expiredFiredRef.current = false;
    setTimerAnchorAt(null);
    setTimerRemainingMs(dur);
    setDisplayRemainingMs(dur);
  }, [durationRef]);

  const addTime = useCallback(
    (deltaMs: number) => {
      const now = Date.now();
      const currentRem = computeRemainingTimerMs(remainingRef.current, anchorRef.current, now);
      const nextRem = Math.max(0, currentRem + Math.trunc(deltaMs));
      const nextDur = Math.max(durationRef.current, nextRem);
      expiredFiredRef.current = false;
      setTimerDurationMs(nextDur);
      setTimerRemainingMs(nextRem);
      setDisplayRemainingMs(nextRem);
      if (anchorRef.current !== null) {
        setTimerAnchorAt(now);
      }
    },
    [remainingRef, anchorRef, durationRef]
  );

  const clear = useCallback(() => {
    expiredFiredRef.current = false;
    setTimerAnchorAt(null);
    setTimerDurationMs(0);
    setTimerRemainingMs(0);
    setDisplayRemainingMs(0);
  }, []);

  return {
    timerDurationMs,
    timerRemainingMs,
    timerAnchorAt,
    displayRemainingMs,
    isTimerRunning: timerAnchorAt !== null && timerDurationMs > 0,
    configureForSlide,
    start,
    pause,
    reset,
    addTime,
    clear,
  };
}
