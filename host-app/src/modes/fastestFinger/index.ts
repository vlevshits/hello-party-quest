import { useState, useRef, useEffect, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, RoundResult, FastestFingerPhase, BoxEventStatus, RoundResultType } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface FastestFingerModeOptions {
  boxes: ButtonBox[];
}

export interface FastestFingerModeState {
  mode: OperatingMode.FastestFinger;
  roundStatus: RoundStatus;
  winnerId: number | null;
  roundResult: RoundResultType;
  ffPhase: FastestFingerPhase;
  ffDisqualified: number[];
  ffReactionMs: number | null;
  timers: Record<number, number>;
  startFastestFinger: () => Promise<void>;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useFastestFingerMode({ boxes }: FastestFingerModeOptions): FastestFingerModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [ffPhase, setFfPhase] = useState<FastestFingerPhase>(FastestFingerPhase.Idle);
  const [ffDisqualified, setFfDisqualified] = useState<number[]>([]);
  const [ffReactionMs, setFfReactionMs] = useState<number | null>(null);
  const [timers, setTimers] = useState<Record<number, number>>({});

  const ffGoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ffGoStartRef = useRef<number>(0);
  const stoppedTimersRef = useRef<Record<number, number>>({});
  const winnerIdRef = useRef<number | null>(null);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const ffDisqualifiedRef = useRef(ffDisqualified);
  useEffect(() => {
    ffDisqualifiedRef.current = ffDisqualified;
  }, [ffDisqualified]);

  const clearAllTimers = useCallback(() => {
    if (ffGoTimerRef.current) {
      clearTimeout(ffGoTimerRef.current);
      ffGoTimerRef.current = null;
    }
    if (tickerIntervalRef.current) {
      clearInterval(tickerIntervalRef.current);
      tickerIntervalRef.current = null;
    }
  }, []);

  const resetRound = useCallback(async () => {
    clearAllTimers();
    stoppedTimersRef.current = {};
    winnerIdRef.current = null;
    setWinnerId(null);
    setFfPhase(FastestFingerPhase.Idle);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setTimers({});
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, [clearAllTimers]);

  const startFastestFinger = useCallback(async () => {
    clearAllTimers();
    stoppedTimersRef.current = {};
    winnerIdRef.current = null;
    setWinnerId(null);
    setFfPhase(FastestFingerPhase.Waiting);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setTimers({});
    setRoundResult(null);
    setRoundStatus(RoundStatus.Waiting);

    for (const b of boxesRef.current) {
      await serialReceiver.setColor(b.id, 255, 0, 0).catch(console.error); // Red = Get ready
      await serialReceiver.unlockBox(b.id).catch(console.error);
    }

    const delay = 1500 + Math.random() * 3500;
    ffGoTimerRef.current = setTimeout(async () => {
      setFfPhase(FastestFingerPhase.Active);
      setRoundStatus(RoundStatus.Active);
      const startTime = Date.now();
      ffGoStartRef.current = startTime;

      const activeBoxes = boxesRef.current;
      const currentDisq = ffDisqualifiedRef.current;

      for (const b of activeBoxes) {
        if (!currentDisq.includes(b.id)) {
          await serialReceiver.setColor(b.id, 0, 255, 0).catch(console.error); // Green = GO
        }
      }

      // Start 30ms live ticker for all active non-disqualified boxes
      tickerIntervalRef.current = setInterval(() => {
        const now = Date.now();
        const currentBoxes = boxesRef.current;
        const disq = ffDisqualifiedRef.current;
        const stopped = stoppedTimersRef.current;
        const newTimers: Record<number, number> = {};

        for (const b of currentBoxes) {
          if (!disq.includes(b.id)) {
            if (stopped[b.id] !== undefined) {
              newTimers[b.id] = stopped[b.id];
            } else {
              newTimers[b.id] = Math.max(0, now - startTime);
            }
          }
        }
        setTimers(newTimers);
      }, 30);
    }, delay);
  }, [clearAllTimers]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Waiting) {
            // False start! Disqualify box
            setFfDisqualified((prev) => (prev.includes(payload.box_id) ? prev : [...prev, payload.box_id]));
            serialReceiver.lockBox(payload.box_id).catch(console.error);
            return prevStatus;
          } else if (prevStatus === RoundStatus.Active || prevStatus === RoundStatus.Finished) {
            if (
              ffDisqualifiedRef.current.includes(payload.box_id) ||
              stoppedTimersRef.current[payload.box_id] !== undefined
            ) {
              return prevStatus;
            }

            const elapsed = ffGoStartRef.current > 0 ? Date.now() - ffGoStartRef.current : 0;
            stoppedTimersRef.current[payload.box_id] = elapsed;

            serialReceiver.lockBox(payload.box_id).catch(console.error);

            if (winnerIdRef.current === null) {
              winnerIdRef.current = payload.box_id;
              setWinnerId(payload.box_id);
              setFfReactionMs(elapsed);
              setRoundResult(RoundResult.Success);
              setFfPhase(FastestFingerPhase.Finished);
            }

            setTimers((prev) => ({ ...prev, [payload.box_id]: elapsed }));

            const currentBoxes = boxesRef.current;
            const disq = ffDisqualifiedRef.current;
            const activeEligibleBoxes = currentBoxes.filter((b) => !disq.includes(b.id));
            const allPressed = activeEligibleBoxes.every(
              (b) => stoppedTimersRef.current[b.id] !== undefined
            );

            if (allPressed && activeEligibleBoxes.length > 0) {
              if (tickerIntervalRef.current) {
                clearInterval(tickerIntervalRef.current);
                tickerIntervalRef.current = null;
              }
              serialReceiver.lockAll().catch(console.error);
            }

            return RoundStatus.Finished;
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
  }, [clearAllTimers]);

  return {
    mode: OperatingMode.FastestFinger,
    roundStatus,
    winnerId,
    roundResult,
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    timers,
    startFastestFinger,
    startRound: startFastestFinger,
    resetRound
  };
}
