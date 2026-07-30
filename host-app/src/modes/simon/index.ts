import { useState, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, RoundResult } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

export interface SimonModeOptions {
  boxes: ButtonBox[];
}

export interface SimonModeState {
  mode: OperatingMode.Simon;
  roundStatus: RoundStatus;
  roundResult: RoundResult;
  setRoundResult: (res: RoundResult) => void;
  simonSequence: number[];
  simonCurrentStep: number;
  simonPhase: "idle" | "playback" | "player";
  setSimonPhase: (p: "idle" | "playback" | "player") => void;
  simonStartSteps: number;
  setSimonStartSteps: (n: number) => void;
  simonGrowSteps: boolean;
  setSimonGrowSteps: (v: boolean) => void;
  simonRound: number;
  startSimonRound: () => Promise<void>;
  simonAdvance: () => Promise<void>;
  resetSimonRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useSimonMode({ boxes }: SimonModeOptions): SimonModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [roundResult, setRoundResult] = useState<RoundResult>(null);
  const [simonSequence, setSimonSequence] = useState<number[]>([]);
  const [simonCurrentStep, setSimonCurrentStep] = useState<number>(0);
  const [simonPhase, setSimonPhase] = useState<"idle" | "playback" | "player">("idle");
  const [simonStartSteps, setSimonStartSteps] = useState<number>(3);
  const [simonGrowSteps, setSimonGrowSteps] = useState<boolean>(true);
  const [simonRound, setSimonRound] = useState<number>(0);

  const startSimonRound = useCallback(async () => {
    const isSuccess = roundResult === "SUCCESS";
    const newRound = isSuccess ? simonRound + 1 : 1;
    setSimonRound(newRound);

    const activeBoxIds = boxes.map((b) => b.id);
    if (activeBoxIds.length === 0) return;

    const targetLength = simonGrowSteps ? simonStartSteps + (newRound - 1) : simonStartSteps;
    let seq: number[] = [];

    if (newRound === 1 || simonSequence.length === 0) {
      let lastId = -1;
      for (let i = 0; i < targetLength; i++) {
        const candidates = activeBoxIds.filter((id) => id !== lastId);
        const pickId =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : activeBoxIds[0];
        seq.push(pickId);
        lastId = pickId;
      }
    } else {
      seq = [...simonSequence];
      let lastId = seq[seq.length - 1];
      while (seq.length < targetLength) {
        const candidates = activeBoxIds.filter((id) => id !== lastId);
        const pickId =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : activeBoxIds[0];
        seq.push(pickId);
        lastId = pickId;
      }
    }

    setSimonSequence(seq);
    setSimonCurrentStep(0);
    setSimonPhase("playback");
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);

    for (const bId of activeBoxIds) {
      await serialReceiver.unlockBox(bId).catch(console.error);
    }
  }, [boxes, simonRound, simonSequence, simonGrowSteps, simonStartSteps, roundResult]);

  const simonAdvance = useCallback(async () => {
    if (simonCurrentStep < simonSequence.length - 1) {
      setSimonCurrentStep((prev) => prev + 1);
    } else {
      setSimonPhase("player");
      setSimonCurrentStep(0);
    }
  }, [simonCurrentStep, simonSequence.length]);

  const resetSimonRound = useCallback(async () => {
    if (simonSequence.length === 0) return;
    setSimonCurrentStep(0);
    setSimonPhase("playback");
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    for (const b of boxes) {
      await serialReceiver.unlockBox(b.id).catch(console.error);
    }
  }, [boxes, simonSequence.length]);

  const resetRound = useCallback(async () => {
    setSimonSequence([]);
    setSimonCurrentStep(0);
    setSimonPhase("idle");
    setSimonRound(0);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  return {
    mode: OperatingMode.Simon,
    roundStatus,
    roundResult,
    setRoundResult,
    simonSequence,
    simonCurrentStep,
    simonPhase,
    setSimonPhase,
    simonStartSteps,
    setSimonStartSteps,
    simonGrowSteps,
    setSimonGrowSteps,
    simonRound,
    startSimonRound,
    simonAdvance,
    resetSimonRound,
    resetRound
  };
}
