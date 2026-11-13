import { useState, useEffect, useRef, useCallback } from "react";
import { OperatingMode, RoundStatus, ButtonBox, RoundResult, SimonPhase, RoundResultType, BoxEventStatus } from "../types";
import { SoundEffectType, StorageKey } from "../../types/enums";
import { DEFAULT_SIMON_COLOR_HEX } from "../config";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { getActivePaletteColors } from "../../data/palettes";

export interface SimonModeOptions {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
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

export function useSimonMode({ boxes, isMasterPaused = false }: SimonModeOptions): SimonModeState {
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Idle);
  const [roundResult, setRoundResult] = useState<RoundResultType>(null);
  const [simonSequence, setSimonSequence] = useState<number[]>([]);
  const [simonCurrentStep, setSimonCurrentStep] = useState<number>(0);
  const [simonPhase, setSimonPhase] = useState<SimonPhase>(SimonPhase.Idle);
  const [simonStartSteps, setSimonStartSteps] = useState<number>(3);
  const [simonGrowSteps, setSimonGrowSteps] = useState<boolean>(true);
  const [simonRound, setSimonRound] = useState<number>(0);
  const [boxColors, setBoxColors] = useState<Record<number, string>>(() => {
    const paletteColors = getActivePaletteColors(
      typeof window !== "undefined" ? localStorage.getItem(StorageKey.SelectedPalette) : null
    );
    const initialColors: Record<number, string> = {};
    boxes.forEach((box, i) => {
      initialColors[box.id] = paletteColors[i % paletteColors.length];
    });
    return initialColors;
  });

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const isMasterPausedRef = useRef(isMasterPaused);
  useEffect(() => {
    isMasterPausedRef.current = isMasterPaused;
  }, [isMasterPaused]);

  const simonSequenceRef = useRef(simonSequence);
  useEffect(() => {
    simonSequenceRef.current = simonSequence;
  }, [simonSequence]);

  const simonCurrentStepRef = useRef(simonCurrentStep);
  useEffect(() => {
    simonCurrentStepRef.current = simonCurrentStep;
  }, [simonCurrentStep]);

  const simonPhaseRef = useRef(simonPhase);
  useEffect(() => {
    simonPhaseRef.current = simonPhase;
  }, [simonPhase]);

  const roundStatusRef = useRef(roundStatus);
  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  const boxColorsRef = useRef(boxColors);
  useEffect(() => {
    boxColorsRef.current = boxColors;
  }, [boxColors]);

  useEffect(() => {
    const list = boxes;
    if (list.length === 0) return;
    const paletteColors = getActivePaletteColors(
      typeof window !== "undefined" ? localStorage.getItem(StorageKey.SelectedPalette) : null
    );
    const newBoxColors: Record<number, string> = {};
    list.forEach((b, i) => {
      const assignedColor = paletteColors[i % paletteColors.length];
      newBoxColors[b.id] = assignedColor;
      if (!isMasterPausedRef.current) {
        serialReceiver.setHexColor(b.id, assignedColor).catch(console.error);
      }
    });
    setBoxColors(newBoxColors);
  }, [boxes]);

  const applyColorsToHardware = useCallback(async (colorsMap: Record<number, string>) => {
    if (isMasterPausedRef.current) return;
    for (const [idStr, color] of Object.entries(colorsMap)) {
      const bId = Number(idStr);
      await serialReceiver.setHexColor(bId, color).catch(console.error);
    }
  }, []);

  const playerPhaseStartTimestampRef = useRef<number>(0);

  const startSimonRound = useCallback(async () => {
    const isSuccess = roundResult === RoundResult.Success;
    const newRound = isSuccess ? simonRound + 1 : 1;
    setSimonRound(newRound);

    const list = boxesRef.current;
    const activeBoxIds = list.length > 0 ? list.map((b) => b.id) : [1, 2, 3, 4];
    const paletteColors = getActivePaletteColors(
      typeof window !== "undefined" ? localStorage.getItem(StorageKey.SelectedPalette) : null
    );

    const newBoxColors: Record<number, string> = {};
    activeBoxIds.forEach((bId, i) => {
      newBoxColors[bId] = paletteColors[i % paletteColors.length];
    });
    setBoxColors(newBoxColors);
    await applyColorsToHardware(newBoxColors);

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
    simonSequenceRef.current = seq;
    setSimonCurrentStep(0);
    simonCurrentStepRef.current = 0;
    setSimonPhase(SimonPhase.Playback);
    simonPhaseRef.current = SimonPhase.Playback;
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    roundStatusRef.current = RoundStatus.Active;

    await serialReceiver.lockAll().catch(console.error);
    if (seq.length > 0 && !isMasterPausedRef.current) {
      const stepColor = newBoxColors[seq[0]] || paletteColors[0] || DEFAULT_SIMON_COLOR_HEX;
      await serialReceiver.setHexColor(seq[0], stepColor).catch(console.error);
      soundEngine.playSimonTone(seq[0]);
    }
  }, [simonRound, roundResult, simonGrowSteps, simonStartSteps, applyColorsToHardware]);

  const startPlayerPhase = useCallback(async () => {
    playerPhaseStartTimestampRef.current = Date.now() + 50;
    setSimonPhase(SimonPhase.Player);
    simonPhaseRef.current = SimonPhase.Player;
    setSimonCurrentStep(0);
    simonCurrentStepRef.current = 0;
    await applyColorsToHardware(boxColorsRef.current);
    await serialReceiver.unlockAll().catch(console.error);
  }, [applyColorsToHardware]);

  const simonAdvance = useCallback(async () => {
    if (isMasterPausedRef.current) return;
    if (simonPhase === SimonPhase.Playback) {
      if (simonCurrentStep < simonSequence.length - 1) {
        const nextStep = simonCurrentStep + 1;
        setSimonCurrentStep(nextStep);
        simonCurrentStepRef.current = nextStep;
        const boxId = simonSequence[nextStep];
        const stepColor = boxColorsRef.current[boxId] || DEFAULT_SIMON_COLOR_HEX;
        await serialReceiver.setHexColor(boxId, stepColor).catch(console.error);
        soundEngine.playSimonTone(boxId);
      } else {
        await startPlayerPhase();
      }
    } else if (simonPhase === SimonPhase.Player) {
      if (simonCurrentStep < simonSequence.length - 1) {
        const nextStep = simonCurrentStep + 1;
        simonCurrentStepRef.current = nextStep;
        setSimonCurrentStep(nextStep);
      } else {
        soundEngine.playSfx(SoundEffectType.RoundWin);
        setRoundResult(RoundResult.Success);
        roundStatusRef.current = RoundStatus.Finished;
        setRoundStatus(RoundStatus.Finished);
        simonPhaseRef.current = SimonPhase.Idle;
        setSimonPhase(SimonPhase.Idle);
        await applyColorsToHardware(boxColorsRef.current);
      }
    }
  }, [simonPhase, simonCurrentStep, simonSequence, startPlayerPhase, applyColorsToHardware]);

  const successSimonRound = useCallback(async () => {
    soundEngine.playSfx(SoundEffectType.RoundWin);
    setRoundResult(RoundResult.Success);
    roundStatusRef.current = RoundStatus.Finished;
    setRoundStatus(RoundStatus.Finished);
    simonPhaseRef.current = SimonPhase.Idle;
    setSimonPhase(SimonPhase.Idle);
    await applyColorsToHardware(boxColorsRef.current);
  }, [applyColorsToHardware]);

  const failSimonRound = useCallback(async () => {
    soundEngine.playSfx(SoundEffectType.Incorrect);
    setRoundResult(RoundResult.Failed);
    roundStatusRef.current = RoundStatus.Finished;
    setRoundStatus(RoundStatus.Finished);
    simonPhaseRef.current = SimonPhase.Idle;
    setSimonPhase(SimonPhase.Idle);
    await applyColorsToHardware(boxColorsRef.current);
  }, [applyColorsToHardware]);

  const resetSimonRound = useCallback(async () => {
    if (simonSequence.length === 0) return;
    setSimonCurrentStep(0);
    simonCurrentStepRef.current = 0;
    setSimonPhase(SimonPhase.Playback);
    simonPhaseRef.current = SimonPhase.Playback;
    setRoundResult(null);
    setRoundStatus(RoundStatus.Active);
    roundStatusRef.current = RoundStatus.Active;
    await applyColorsToHardware(boxColorsRef.current);
    await serialReceiver.lockAll().catch(console.error);
  }, [simonSequence.length, applyColorsToHardware]);

  const resetRound = useCallback(async () => {
    setSimonSequence([]);
    simonSequenceRef.current = [];
    setSimonCurrentStep(0);
    simonCurrentStepRef.current = 0;
    setSimonPhase(SimonPhase.Idle);
    simonPhaseRef.current = SimonPhase.Idle;
    setSimonRound(0);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Idle);
    roundStatusRef.current = RoundStatus.Idle;
    await serialReceiver.restoreStandby().catch(console.error);
    await serialReceiver.unlockAll().catch(console.error);
    for (const b of boxesRef.current) {
      if (b.color) {
        await serialReceiver.setHexColor(b.id, b.color).catch(console.error);
      }
    }
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status !== BoxEventStatus.Pressed) return;
        if (
          isMasterPausedRef.current ||
          simonPhaseRef.current !== SimonPhase.Player ||
          roundStatusRef.current !== RoundStatus.Active ||
          Date.now() < playerPhaseStartTimestampRef.current
        ) {
          return;
        }

        const expectedBox = simonSequenceRef.current[simonCurrentStepRef.current];
        if (payload.box_id === expectedBox) {
          soundEngine.playSimonTone(payload.box_id);
          const nextStep = simonCurrentStepRef.current + 1;
          if (nextStep >= simonSequenceRef.current.length) {
            soundEngine.playSfx(SoundEffectType.RoundWin);
            roundStatusRef.current = RoundStatus.Finished;
            simonPhaseRef.current = SimonPhase.Idle;
            setRoundResult(RoundResult.Success);
            setRoundStatus(RoundStatus.Finished);
            setSimonPhase(SimonPhase.Idle);
            applyColorsToHardware(boxColorsRef.current);
          } else {
            simonCurrentStepRef.current = nextStep;
            setSimonCurrentStep(nextStep);
          }
        } else {
          soundEngine.playSfx(SoundEffectType.Incorrect);
          roundStatusRef.current = RoundStatus.Finished;
          simonPhaseRef.current = SimonPhase.Idle;
          setRoundResult(RoundResult.Failed);
          setRoundStatus(RoundStatus.Finished);
          setSimonPhase(SimonPhase.Idle);
          serialReceiver.lockAll().catch(console.error);
          applyColorsToHardware(boxColorsRef.current);
        }
      })
      .then((unsub) => {
        unlisten = unsub;
      });

    return () => {
      if (unlisten) unlisten();
    };
  }, [applyColorsToHardware]);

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
    resetRound,
  };
}
