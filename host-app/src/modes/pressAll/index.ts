import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, BoxEventStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface PressAllModeOptions {
  boxes: ButtonBox[];
}

export interface PressAllModeState {
  mode: OperatingMode.PressAll;
  roundStatus: RoundStatus;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function usePressAllMode({ boxes }: PressAllModeOptions): PressAllModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const startRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Active) {
            serialReceiver.lockBox(payload.box_id).catch(console.error);
            const remainingUnpressed = boxesRef.current.filter(
              (b) => b.id !== payload.box_id && !b.isLocked
            );
            if (remainingUnpressed.length === 0) {
              return RoundStatus.AllPressed;
            }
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
    mode: OperatingMode.PressAll,
    roundStatus,
    startRound,
    resetRound
  };
}
