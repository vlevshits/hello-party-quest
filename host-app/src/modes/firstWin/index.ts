import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, BoxEventStatus, ButtonBox } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface FirstWinModeOptions {
  boxes?: ButtonBox[];
}

export interface FirstWinModeState {
  mode: OperatingMode.FirstWin;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timers: Record<number, number>;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useFirstWinMode({ boxes = [] }: FirstWinModeOptions = {}): FirstWinModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [timers, setTimers] = useState<Record<number, number>>({});
  const startTimeRef = useRef<number | null>(null);
  const boxesRef = useRef(boxes);

  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const startRound = useCallback(async () => {
    setWinnerId(null);
    setTimers({});
    startTimeRef.current = Date.now();
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setWinnerId(null);
    setTimers({});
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
          if (next[b.id] === undefined) {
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
            soundEngine.playSfx(SoundEffectType.Buzzer);
            setWinnerId(payload.box_id);
            setTimers((prev) => ({ ...prev, [payload.box_id]: pressTime }));
            serialReceiver.lockOthers(payload.box_id).catch(console.error);
            return RoundStatus.Checking;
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
    mode: OperatingMode.FirstWin,
    roundStatus,
    winnerId,
    timers,
    startRound,
    resetRound
  };
}
