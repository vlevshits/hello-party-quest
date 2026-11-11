import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, BoxEventStatus, ButtonBox } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface FirstWinModeOptions {
  boxes?: ButtonBox[];
  isMasterPaused?: boolean;
}

export interface FirstWinModeState {
  mode: OperatingMode.FirstWin;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timers: Record<number, number>;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useFirstWinMode({
  boxes = [],
  isMasterPaused = false,
}: FirstWinModeOptions = {}): FirstWinModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [timers, setTimers] = useState<Record<number, number>>({});

  const startTimeRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const roundStatusRef = useRef<RoundStatus>(RoundStatus.Idle);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);
  const boxesRef = useRef(boxes);

  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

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

  const startRound = useCallback(async () => {
    setWinnerId(null);
    setTimers({});
    startTimeRef.current = Date.now();
    pausedAtRef.current = null;
    roundStatusRef.current = RoundStatus.Active;
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setWinnerId(null);
    setTimers({});
    startTimeRef.current = null;
    pausedAtRef.current = null;
    roundStatusRef.current = RoundStatus.Idle;
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  // Live timer tick during active round (frozen while master-paused)
  useEffect(() => {
    if (roundStatus !== RoundStatus.Active || isMasterPaused || !startTimeRef.current) return;
    const interval = setInterval(() => {
      if (!startTimeRef.current || isMasterPausedRef.current) return;
      const elapsed = Date.now() - startTimeRef.current;
      setTimers((prev) => {
        const next = { ...prev };
        boxesRef.current.forEach((b) => {
          if (next[b.id] === undefined) {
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

        roundStatusRef.current = RoundStatus.Checking;
        const pressTime = startTimeRef.current ? Math.max(0, Date.now() - startTimeRef.current) : 0;

        soundEngine.playSfx(SoundEffectType.Buzzer);
        setWinnerId(payload.box_id);
        setTimers((prev) => ({ ...prev, [payload.box_id]: pressTime }));
        setRoundStatus(RoundStatus.Checking);
        serialReceiver.lockOthers(payload.box_id).catch(console.error);
      })
      .then((unsub) => {
        unlisten = unsub;
      });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return {
    mode: OperatingMode.FirstWin,
    roundStatus,
    winnerId,
    timers,
    startRound,
    resetRound,
  };
}
