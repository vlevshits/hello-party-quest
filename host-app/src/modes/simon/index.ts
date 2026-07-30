import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, RoundResult, SimonPhase, RoundResultType, BoxEventStatus } from "../types";
import { serialReceiver } from "../../services/serialReceiver";

const SIMON_PALETTE = [
  "#FF0000", // Red
  "#00FF00", // Green
  "#0000FF", // Blue
  "#FFFF00", // Yellow
  "#FF00FF", // Magenta
  "#00FFFF", // Cyan
  "#FF8000", // Orange
  "#8000FF", // Purple
];

export interface SimonModeOptions {
  boxes: ButtonBox[];
}

export interface SimonModeState {
  mode: OperatingMode.Simon;
  roundStatus: RoundStatus;
  roundResult: RoundResultType;
  setRoundResult: (res: RoundResultType) => void;
  simonSequence: number[];
  simonCurrentStep: number;
  simonPhase: SimonPhase;
  setSimonPhase: (p: SimonPhase) => void;
  simonStartSteps: number;
  setSimonStartSteps: (n: number) => void;
  simonGrowSteps: boolean;
  setSimonGrowSteps: (v: boolean) => void;
  simonRound: number;
  boxColors: Record<number, string>;
  startSimonRound: () => Promise<void>;
  startPlayerPhase: () => Promise<void>;
  simonAdvance: () => Promise<void>;
  successSimonRound: () => Promise<void>;
  failSimonRound: () => Promise<void>;
  resetSimonRound: () => Promise<void>;
  resetRound: () => Promise<void>;
}

export function useSimonMode({ boxes }: SimonModeOptions): SimonModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [simonSequence, setSimonSequence] = useState<number[]>([]);
  const [simonCurrentStep, setSimonCurrentStep] = useState<number>(0);
  const [simonPhase, setSimonPhase] = useState<SimonPhase>(SimonPhase.Idle);
  const [simonStartSteps, setSimonStartSteps] = useState<number>(3);
  const [simonGrowSteps, setSimonGrowSteps] = useState<boolean>(true);
  const [simonRound, setSimonRound] = useState<number>(0);
  const [boxColors, setBoxColors] = useState<Record<number, string>>({});

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const simonSequenceRef = useRef(simonSequence);
  useEffect(() => {
    simonSequenceRef.current = simonSequence;
  }, [simonSequence]);

  const simonCurrentStepRef = useRef(simonCurrentStep);
  useEffect(() => {
    simonCurrentStepRef.current = simonCurrentStep;
  }, [simonCurrentStep]);

  const boxColorsRef = useRef(boxColors);
  useEffect(() => {
    boxColorsRef.current = boxColors;
  }, [boxColors]);

  const assignPaletteColors = useCallback(async (activeBoxIds: number[]) => {
    const newBoxColors: Record<number, string> = {};
    for (let i = 0; i < activeBoxIds.length; i++) {
      const color = SIMON_PALETTE[i % SIMON_PALETTE.length];
      const bId = activeBoxIds[i];
      newBoxColors[bId] = color;
      await serialReceiver.setHexColor(bId, color).catch(console.error);
    }
    setBoxColors(newBoxColors);
    return newBoxColors;
  }, []);

  const startSimonRound = useCallback(async () => {
    const isSuccess = roundResult === RoundResult.Success;
    const newRound = isSuccess ? simonRound + 1 : 1;
    setSimonRound(newRound);

    const list = boxesRef.current;
    const activeBoxIds = list.length > 0 ? list.map((b) => b.id) : [1, 2, 3, 4];
    const assignedColors = await assignPaletteColors(activeBoxIds);

    const targetLength = simonGrowSteps ? simonStartSteps + (newRound - 1) : simonStartSteps;
    let seq: number[] = [];

    if (newRound === 1 || simonSequenceRef.current.length === 0) {
      for (let i = 0; i < targetLength; i++) {
        const pickId = activeBoxIds[Math.floor(Math.random() * activeBoxIds.length)];
        seq.push(pickId);
      }
    } else {
      seq = [...simonSequenceRef.current];
      while (seq.length < targetLength) {
        const pickId = activeBoxIds[Math.floor(Math.random() * activeBoxIds.length)];
        seq.push(pickId);
      }
    }

    setSimonSequence(seq);
    setSimonCurrentStep(0);
    setSimonPhase(SimonPhase.Playback);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);

    await serialReceiver.lockAll().catch(console.error);
    if (seq.length > 0) {
      const stepColor = assignedColors[seq[0]] || "#BF5AF2";
      await serialReceiver.setHexColor(seq[0], stepColor).catch(console.error);
    }
  }, [simonRound, roundResult, simonGrowSteps, simonStartSteps, assignPaletteColors]);

  const startPlayerPhase = useCallback(async () => {
    setSimonPhase(SimonPhase.Player);
    setSimonCurrentStep(0);
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const simonAdvance = useCallback(async () => {
    if (simonPhase === SimonPhase.Playback) {
      if (simonCurrentStep < simonSequence.length - 1) {
        const nextStep = simonCurrentStep + 1;
        setSimonCurrentStep(nextStep);
        const boxId = simonSequence[nextStep];
        const stepColor = boxColorsRef.current[boxId] || "#BF5AF2";
        await serialReceiver.setHexColor(boxId, stepColor).catch(console.error);
      } else {
        await startPlayerPhase();
      }
    } else if (simonPhase === SimonPhase.Player) {
      if (simonCurrentStep < simonSequence.length - 1) {
        setSimonCurrentStep((prev) => prev + 1);
      } else {
        setRoundResult(RoundResult.Success);
        setRoundStatus(RoundStatus.Finished);
        setSimonPhase(SimonPhase.Idle);
        await serialReceiver.lockAll().catch(console.error);
      }
    }
  }, [simonPhase, simonCurrentStep, simonSequence, startPlayerPhase]);

  const successSimonRound = useCallback(async () => {
    setRoundResult(RoundResult.Success);
    setRoundStatus(RoundStatus.Finished);
    setSimonPhase(SimonPhase.Idle);
    await serialReceiver.lockAll().catch(console.error);
  }, []);

  const failSimonRound = useCallback(async () => {
    setRoundResult(RoundResult.Failed);
    setRoundStatus(RoundStatus.Finished);
    setSimonPhase(SimonPhase.Idle);
    await serialReceiver.lockAll().catch(console.error);
  }, []);

  const resetSimonRound = useCallback(async () => {
    if (simonSequence.length === 0) return;
    setSimonCurrentStep(0);
    setSimonPhase(SimonPhase.Playback);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.lockAll().catch(console.error);
  }, [simonSequence.length]);

  const resetRound = useCallback(async () => {
    setSimonSequence([]);
    setSimonCurrentStep(0);
    setSimonPhase(SimonPhase.Idle);
    setSimonRound(0);
    setBoxColors({});
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver.onButtonEvent((payload) => {
      if (payload.status === BoxEventStatus.Pressed) {
        setSimonPhase((currentPhase) => {
          if (currentPhase === SimonPhase.Player) {
            const expectedBox = simonSequenceRef.current[simonCurrentStepRef.current];
            if (payload.box_id === expectedBox) {
              const nextStep = simonCurrentStepRef.current + 1;
              if (nextStep >= simonSequenceRef.current.length) {
                setRoundResult(RoundResult.Success);
                setRoundStatus(RoundStatus.Finished);
                serialReceiver.lockAll().catch(console.error);
                return SimonPhase.Idle;
              } else {
                setSimonCurrentStep(nextStep);
              }
            } else {
              setRoundResult(RoundResult.Failed);
              setRoundStatus(RoundStatus.Finished);
              serialReceiver.lockAll().catch(console.error);
              return SimonPhase.Idle;
            }
          }
          return currentPhase;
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
    boxColors,
    startSimonRound,
    startPlayerPhase,
    simonAdvance,
    successSimonRound,
    failSimonRound,
    resetSimonRound,
    resetRound
  };
}
