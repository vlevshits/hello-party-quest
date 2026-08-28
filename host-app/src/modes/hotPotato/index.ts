import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType, BoxEventStatus } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface HotPotatoModeOptions {
  boxes: ButtonBox[];
}

export interface HotPotatoModeState {
  mode: OperatingMode.HotPotato;
  roundStatus: RoundStatus;
  hotBoxId: number | null;
  winnerId: number | null;
  roundResult: RoundResultType;
  startRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useHotPotatoMode({ boxes }: HotPotatoModeOptions): HotPotatoModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [hotBoxId, setHotBoxId] = useState<number | null>(null);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [pressedSafeBoxIds, setPressedSafeBoxIds] = useState<number[]>([]);

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const hotBoxIdRef = useRef(hotBoxId);
  useEffect(() => {
    hotBoxIdRef.current = hotBoxId;
  }, [hotBoxId]);

  const pressedSafeBoxIdsRef = useRef(pressedSafeBoxIds);
  useEffect(() => {
    pressedSafeBoxIdsRef.current = pressedSafeBoxIds;
  }, [pressedSafeBoxIds]);

  const startRound = useCallback(async () => {
    const list = boxesRef.current;
    const activeBoxIds = list.length > 0 ? list.map((b) => b.id) : [1];
    const randomIndex = Math.floor(Math.random() * activeBoxIds.length);
    const selectedHotId = activeBoxIds[randomIndex];

    setHotBoxId(selectedHotId);
    setWinnerId(null);
    setRoundResult(null);
    setPressedSafeBoxIds([]);
    setRoundStatus(RoundStatus.Active);

    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    setHotBoxId(null);
    setWinnerId(null);
    setRoundResult(null);
    setPressedSafeBoxIds([]);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setRoundStatus((prevStatus) => {
          if (prevStatus === RoundStatus.Active) {
            const hotId = hotBoxIdRef.current;
            if (hotId !== null && payload.box_id === hotId) {
              soundEngine.playSfx(SoundEffectType.Explosion);
              setWinnerId(null);
              setRoundResult(RoundResult.Failed);
              serialReceiver.lockAll().catch(console.error);
              return RoundStatus.Finished;
            } else {
              serialReceiver.lockBox(payload.box_id).catch(console.error);
              const list = boxesRef.current;
              const allSafeIds = list.filter((b) => b.id !== hotId).map((b) => b.id);
              const updatedPressed = Array.from(new Set([...pressedSafeBoxIdsRef.current, payload.box_id]));
              setPressedSafeBoxIds(updatedPressed);

              if (allSafeIds.length > 0 && allSafeIds.every((id) => updatedPressed.includes(id))) {
                soundEngine.playSfx(SoundEffectType.RoundWin);
                setWinnerId(null);
                setRoundResult(RoundResult.Success);
                serialReceiver.lockAll().catch(console.error);
                return RoundStatus.Finished;
              } else {
                soundEngine.playSfx(SoundEffectType.Buzzer);
              }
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
    mode: OperatingMode.HotPotato,
    roundStatus,
    hotBoxId,
    winnerId,
    roundResult,
    startRound,
    resetRound
  };
}
