import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, RoundResult, ButtonBox, RoundResultType, BoxEventStatus } from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";

export interface HotPotatoModeOptions {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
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

export function useHotPotatoMode({
  boxes,
  isMasterPaused = false,
}: HotPotatoModeOptions): HotPotatoModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [hotBoxId, setHotBoxId] = useState<number | null>(null);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);

  const boxesRef = useRef(boxes);
  const hotBoxIdRef = useRef<number | null>(null);
  const roundStatusRef = useRef<RoundStatus>(RoundStatus.Idle);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);
  const pressedSafeBoxIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  useEffect(() => {
    isMasterPausedRef.current = isMasterPaused;
  }, [isMasterPaused]);

  const startRound = useCallback(async () => {
    const list = boxesRef.current.filter((b) => !b.isOffline);
    const activeBoxIds = list.length > 0 ? list.map((b) => b.id) : [1];
    const randomIndex = Math.floor(Math.random() * activeBoxIds.length);
    const selectedHotId = activeBoxIds[randomIndex];

    hotBoxIdRef.current = selectedHotId;
    pressedSafeBoxIdsRef.current.clear();
    roundStatusRef.current = RoundStatus.Active;

    setHotBoxId(selectedHotId);
    setWinnerId(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);

    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetRound = useCallback(async () => {
    hotBoxIdRef.current = null;
    pressedSafeBoxIdsRef.current.clear();
    roundStatusRef.current = RoundStatus.Idle;

    setHotBoxId(null);
    setWinnerId(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status !== BoxEventStatus.Pressed) return;
        if (isMasterPausedRef.current || roundStatusRef.current !== RoundStatus.Active) return;

        const hotId = hotBoxIdRef.current;
        if (hotId !== null && payload.box_id === hotId) {
          roundStatusRef.current = RoundStatus.Finished;
          soundEngine.playSfx(SoundEffectType.Explosion);
          setWinnerId(null);
          setRoundResult(RoundResult.Failed);
          setRoundStatus(RoundStatus.Finished);
          serialReceiver.lockAll().catch(console.error);
          return;
        }

        if (pressedSafeBoxIdsRef.current.has(payload.box_id)) return;
        pressedSafeBoxIdsRef.current.add(payload.box_id);
        serialReceiver.lockBox(payload.box_id).catch(console.error);

        const allSafeIds = boxesRef.current
          .filter((b) => !b.isOffline && b.id !== hotId)
          .map((b) => b.id);

        if (allSafeIds.length > 0 && allSafeIds.every((id) => pressedSafeBoxIdsRef.current.has(id))) {
          roundStatusRef.current = RoundStatus.Finished;
          soundEngine.playSfx(SoundEffectType.RoundWin);
          setWinnerId(null);
          setRoundResult(RoundResult.Success);
          setRoundStatus(RoundStatus.Finished);
          serialReceiver.lockAll().catch(console.error);
        } else {
          soundEngine.playSfx(SoundEffectType.Buzzer);
        }
      })
      .then((unsub) => {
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
    resetRound,
  };
}
