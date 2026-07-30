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

  const ffGoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ffGoStartRef = useRef<number>(0);
  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const resetRound = useCallback(async () => {
    if (ffGoTimerRef.current) {
      clearTimeout(ffGoTimerRef.current);
      ffGoTimerRef.current = null;
    }
    setWinnerId(null);
    setFfPhase(FastestFingerPhase.Idle);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, []);

  const startFastestFinger = useCallback(async () => {
    if (ffGoTimerRef.current) {
      clearTimeout(ffGoTimerRef.current);
      ffGoTimerRef.current = null;
    }
    setWinnerId(null);
    setFfPhase(FastestFingerPhase.Waiting);
    setFfDisqualified([]);
    setFfReactionMs(null);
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
      ffGoStartRef.current = Date.now();
      for (const b of boxesRef.current) {
        if (!ffDisqualified.includes(b.id)) {
          await serialReceiver.setColor(b.id, 0, 255, 0).catch(console.error); // Green = GO
        }
      }
    }, delay);
  }, [ffDisqualified]);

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
          } else if (prevStatus === RoundStatus.Active) {
            // Record reaction time
            const elapsed = ffGoStartRef.current > 0 ? Date.now() - ffGoStartRef.current : null;
            if (elapsed !== null) setFfReactionMs(elapsed);
            setWinnerId(payload.box_id);
            setRoundResult(RoundResult.Success);
            setFfPhase(FastestFingerPhase.Finished);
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
      if (ffGoTimerRef.current) clearTimeout(ffGoTimerRef.current);
      if (unlisten) unlisten();
    };
  }, []);

  return {
    mode: OperatingMode.FastestFinger,
    roundStatus,
    winnerId,
    roundResult,
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    startFastestFinger,
    startRound: startFastestFinger,
    resetRound
  };
}
