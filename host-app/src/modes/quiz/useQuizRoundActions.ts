import { useCallback, useRef } from "react";
import { useLatest } from "@/hooks/infra/useLatest";
import { getBoxIdsForTeam } from "@/lib/quizHardwareSync";
import { DEFAULT_BOX_COLOR_HEX } from "@/modes/config";
import type {
  ButtonBox,
  QuizProgram,
  QuizQuestionSlide,
  QuizSlide,
  Team,
} from "@/modes/types";
import { soundEngine } from "@/services/soundEngine";
import {
  GameFormat,
  QuizInputMode,
  QuizMediaTrack,
  QuizScoringMode,
  QuizSlideType,
  QuizStatus,
  SoundEffectType,
} from "@/types/enums";
import {
  QUIZ_SHARED_SCORE_ID,
  areAnyUnlockedRespondersRemaining,
  buildOptionColors,
  evaluateChoiceSelection,
  getInitialStatusForSlide,
  getSlidePenalty,
  getSlidePoints,
  getSlideTimerMs,
  mapBoxesToOptions,
  resolveChoicePress,
} from "./engine";
import type { UseQuizHardwareBridgeOptions } from "./useQuizHardwareBridge";
import type { QuizTimerState } from "./useQuizTimer";
import type { useQuizPlayback } from "./useQuizPlayback";
import type { useQuizHardwareBridge } from "./useQuizHardwareBridge";

export interface UseQuizRoundActionsOptions {
  activeProgram: QuizProgram | null;
  currentSlide: QuizSlide | null;
  status: QuizStatus;
  slideIndex: number;
  isMasterPaused: boolean;
  selectedOptionIds: string[];
  buzzedTeamId: string | null;
  lockedOutIds: string[];
  isLastSlideCorrect: boolean | null;
  boxes: ButtonBox[];
  sessionTeams: readonly Team[];
  boxAssignments: Record<number, string>;
  activeTeamTurnId: string | null;
  gameFormat: GameFormat;
  inputMode: QuizInputMode;
  scoringMode: QuizScoringMode;
  paletteColors: readonly string[];
  mappedOptionBoxes: Record<string, number>;
  optionColors: Record<string, string>;
  timer: QuizTimerState;
  playbackCtrl: ReturnType<typeof useQuizPlayback>;
  hw: ReturnType<typeof useQuizHardwareBridge>;
  awardScore: (targetId: string | null, delta: number) => void;
  resetSharedScore: () => void;
  setStatus: (status: QuizStatus) => void;
  setSlideIndex: (index: number) => void;
  setSelectedOptionIds: (ids: string[]) => void;
  setBuzzedTeamId: (id: string | null) => void;
  setLockedOutIds: (ids: string[]) => void;
  setShowLeaderboard: (show: boolean) => void;
  setIsLastSlideCorrect: (correct: boolean | null) => void;
}

export function useQuizRoundActions(opts: UseQuizRoundActionsOptions) {
  const hasAdjudicatedSlideRef = useRef(false);
  const lastWinningBoxIdRef = useRef<number | null>(null);

  const activeProgramRef = useLatest(opts.activeProgram);
  const currentSlideRef = useLatest(opts.currentSlide);
  const statusRef = useLatest(opts.status);
  const slideIndexRef = useLatest(opts.slideIndex);
  const isMasterPausedRef = useLatest(opts.isMasterPaused);
  const selectedOptionIdsRef = useLatest(opts.selectedOptionIds);
  const buzzedTeamIdRef = useLatest(opts.buzzedTeamId);
  const lockedOutIdsRef = useLatest(opts.lockedOutIds);
  const isLastSlideCorrectRef = useLatest(opts.isLastSlideCorrect);
  const boxesRef = useLatest(opts.boxes);
  const sessionTeamsRef = useLatest(opts.sessionTeams);
  const boxAssignmentsRef = useLatest(opts.boxAssignments);
  const activeTeamTurnIdRef = useLatest(opts.activeTeamTurnId);
  const gameFormatRef = useLatest(opts.gameFormat);
  const inputModeRef = useLatest(opts.inputMode);
  const scoringModeRef = useLatest(opts.scoringMode);
  const paletteColorsRef = useLatest(opts.paletteColors);
  const mappedOptionBoxesRef = useLatest(opts.mappedOptionBoxes);
  const optionColorsRef = useLatest(opts.optionColors);
  const timerRef = useLatest(opts.timer);
  const playbackCtrlRef = useLatest(opts.playbackCtrl);
  const hwRef = useLatest(opts.hw);
  const awardScoreRef = useLatest(opts.awardScore);
  const resetSharedScoreRef = useLatest(opts.resetSharedScore);
  const setStatusRef = useLatest(opts.setStatus);
  const setSlideIndexRef = useLatest(opts.setSlideIndex);
  const setSelectedOptionIdsRef = useLatest(opts.setSelectedOptionIds);
  const setBuzzedTeamIdRef = useLatest(opts.setBuzzedTeamId);
  const setLockedOutIdsRef = useLatest(opts.setLockedOutIds);
  const setShowLeaderboardRef = useLatest(opts.setShowLeaderboard);
  const setIsLastSlideCorrectRef = useLatest(opts.setIsLastSlideCorrect);

  const loadSlideAtIndex = useCallback(
    (index: number) => {
      const program = activeProgramRef.current;
      if (!program || program.slides.length === 0) return;

      const boundedIndex = Math.max(0, Math.min(program.slides.length - 1, index));
      const slide = program.slides[boundedIndex] ?? null;
      const shouldAutoOpen = Boolean(
        program.autoOpenInput && slide?.type === QuizSlideType.Question
      );
      const nextStatus = getInitialStatusForSlide(slide, shouldAutoOpen);

      hasAdjudicatedSlideRef.current = false;
      lastWinningBoxIdRef.current = null;
      setSlideIndexRef.current(boundedIndex);
      setSelectedOptionIdsRef.current([]);
      setBuzzedTeamIdRef.current(null);
      setLockedOutIdsRef.current([]);
      setIsLastSlideCorrectRef.current(null);
      setStatusRef.current(nextStatus);

      if (slide && slide.type === QuizSlideType.Question) {
        timerRef.current.configureForSlide(getSlideTimerMs(slide, program), {
          autoStart: shouldAutoOpen && !isMasterPausedRef.current,
        });
        playbackCtrlRef.current.setTrackAndAsset(
          QuizMediaTrack.Question,
          slide.media?.id ?? null,
          false
        );
        if (shouldAutoOpen) {
          soundEngine.playSfx(SoundEffectType.RoundStart);
        }
        const mapping = mapBoxesToOptions(boxesRef.current, slide.options ?? []);
        const colors = buildOptionColors(slide.options ?? [], paletteColorsRef.current);
        hwRef.current.syncForState(
          nextStatus,
          slide,
          [],
          [],
          mapping.mappedOptionBoxes,
          colors
        );
      } else {
        timerRef.current.clear();
        playbackCtrlRef.current.setTrackAndAsset(
          QuizMediaTrack.Question,
          slide?.media?.id ?? null,
          false
        );
        hwRef.current.syncForState(nextStatus, slide, [], [], {}, {});
      }
    },
    [
      activeProgramRef,
      boxesRef,
      paletteColorsRef,
      isMasterPausedRef,
      timerRef,
      playbackCtrlRef,
      hwRef,
      setSlideIndexRef,
      setSelectedOptionIdsRef,
      setBuzzedTeamIdRef,
      setLockedOutIdsRef,
      setIsLastSlideCorrectRef,
      setStatusRef,
    ]
  );

  const startQuiz = useCallback(() => {
    const program = activeProgramRef.current;
    if (!program || program.slides.length === 0) return;
    resetSharedScoreRef.current();
    setShowLeaderboardRef.current(false);
    loadSlideAtIndex(0);
  }, [activeProgramRef, resetSharedScoreRef, setShowLeaderboardRef, loadSlideAtIndex]);

  const showQuestion = useCallback(() => {
    const slide = currentSlideRef.current;
    if (!slide || slide.type !== QuizSlideType.Question) return;
    setStatusRef.current(QuizStatus.ShowQuestion);
    hwRef.current.syncForState(
      QuizStatus.ShowQuestion,
      slide,
      selectedOptionIdsRef.current,
      lockedOutIdsRef.current,
      mappedOptionBoxesRef.current,
      optionColorsRef.current
    );
  }, [
    currentSlideRef,
    setStatusRef,
    hwRef,
    selectedOptionIdsRef,
    lockedOutIdsRef,
    mappedOptionBoxesRef,
    optionColorsRef,
  ]);

  const openInput = useCallback(() => {
    const slide = currentSlideRef.current;
    if (!slide || slide.type !== QuizSlideType.Question) return;
    setStatusRef.current(QuizStatus.InputOpen);
    soundEngine.playSfx(SoundEffectType.RoundStart);
    timerRef.current.start();
    hwRef.current.syncForState(
      QuizStatus.InputOpen,
      slide,
      selectedOptionIdsRef.current,
      lockedOutIdsRef.current,
      mappedOptionBoxesRef.current,
      optionColorsRef.current
    );
  }, [
    currentSlideRef,
    setStatusRef,
    timerRef,
    hwRef,
    selectedOptionIdsRef,
    lockedOutIdsRef,
    mappedOptionBoxesRef,
    optionColorsRef,
  ]);

  const reopenInput = useCallback(() => {
    const slide = currentSlideRef.current;
    if (!slide || slide.type !== QuizSlideType.Question) return;
    hasAdjudicatedSlideRef.current = false;
    lastWinningBoxIdRef.current = null;
    setIsLastSlideCorrectRef.current(null);
    setBuzzedTeamIdRef.current(null);
    setStatusRef.current(QuizStatus.InputOpen);
    timerRef.current.start();
    hwRef.current.syncForState(
      QuizStatus.InputOpen,
      slide,
      selectedOptionIdsRef.current,
      lockedOutIdsRef.current,
      mappedOptionBoxesRef.current,
      optionColorsRef.current
    );
  }, [
    currentSlideRef,
    setIsLastSlideCorrectRef,
    setBuzzedTeamIdRef,
    setStatusRef,
    timerRef,
    hwRef,
    selectedOptionIdsRef,
    lockedOutIdsRef,
    mappedOptionBoxesRef,
    optionColorsRef,
  ]);

  const enterRevealAnswer = useCallback(
    (
      isCorrect: boolean | null,
      slide: QuizQuestionSlide,
      selectedIds: readonly string[],
      winningBoxId: number | null
    ) => {
      timerRef.current.pause();
      setStatusRef.current(QuizStatus.RevealAnswer);
      setIsLastSlideCorrectRef.current(isCorrect);

      if (slide.revealMedia) {
        playbackCtrlRef.current.setTrackAndAsset(
          QuizMediaTrack.Reveal,
          slide.revealMedia.id,
          true
        );
      }

      hwRef.current.syncReveal(
        slide,
        isCorrect,
        selectedIds,
        mappedOptionBoxesRef.current,
        winningBoxId
      );
    },
    [
      timerRef,
      setStatusRef,
      setIsLastSlideCorrectRef,
      playbackCtrlRef,
      hwRef,
      mappedOptionBoxesRef,
    ]
  );

  const revealAnswer = useCallback(() => {
    const program = activeProgramRef.current;
    const slide = currentSlideRef.current;
    if (!program || !slide || slide.type !== QuizSlideType.Question) return;

    if (inputModeRef.current === QuizInputMode.Choice && !hasAdjudicatedSlideRef.current) {
      hasAdjudicatedSlideRef.current = true;
      const selected = selectedOptionIdsRef.current;
      const { isCorrect } = evaluateChoiceSelection(slide, selected);
      const targetId =
        program.pointsEnabled &&
        scoringModeRef.current === QuizScoringMode.SharedScore
          ? QUIZ_SHARED_SCORE_ID
          : activeTeamTurnIdRef.current ?? sessionTeamsRef.current[0]?.id ?? null;

      if (isCorrect) {
        if (program.pointsEnabled) {
          awardScoreRef.current(targetId, getSlidePoints(slide, program));
        }
        soundEngine.playSfx(SoundEffectType.Correct);
      } else {
        const penalty = getSlidePenalty(slide, program);
        if (program.pointsEnabled && selected.length > 0 && penalty > 0) {
          awardScoreRef.current(targetId, -penalty);
        }
        soundEngine.playSfx(SoundEffectType.Incorrect);
      }

      enterRevealAnswer(isCorrect, slide, selected, null);
      return;
    }

    enterRevealAnswer(
      isLastSlideCorrectRef.current,
      slide,
      selectedOptionIdsRef.current,
      lastWinningBoxIdRef.current
    );
  }, [
    activeProgramRef,
    currentSlideRef,
    inputModeRef,
    selectedOptionIdsRef,
    scoringModeRef,
    activeTeamTurnIdRef,
    sessionTeamsRef,
    awardScoreRef,
    enterRevealAnswer,
    isLastSlideCorrectRef,
  ]);

  const handleBuzz = useCallback(
    (responderId: string, sourceBoxId?: number): boolean => {
      if (statusRef.current !== QuizStatus.InputOpen) return false;
      if (inputModeRef.current !== QuizInputMode.BuzzerRun) return false;
      if (lockedOutIdsRef.current.includes(responderId)) return false;

      timerRef.current.pause();
      playbackCtrlRef.current.pause();
      soundEngine.playSfx(SoundEffectType.Buzzer);

      let winnerBoxId: number | null = sourceBoxId ?? null;
      if (winnerBoxId === null) {
        if (gameFormatRef.current === GameFormat.Team) {
          winnerBoxId =
            getBoxIdsForTeam(responderId, boxesRef.current, {
              boxAssignments: boxAssignmentsRef.current,
            })[0] ?? null;
        } else if (responderId.startsWith("box-")) {
          const parsed = Number(responderId.slice(4));
          if (Number.isInteger(parsed)) winnerBoxId = parsed;
        }
      }

      let hexColor = DEFAULT_BOX_COLOR_HEX;
      if (gameFormatRef.current === GameFormat.Team) {
        hexColor =
          sessionTeamsRef.current.find((item) => item.id === responderId)?.color ??
          DEFAULT_BOX_COLOR_HEX;
      } else if (winnerBoxId !== null) {
        hexColor =
          boxesRef.current.find((box) => box.id === winnerBoxId)?.color ??
          DEFAULT_BOX_COLOR_HEX;
      } else if (paletteColorsRef.current[0]) {
        hexColor = paletteColorsRef.current[0];
      }

      lastWinningBoxIdRef.current = winnerBoxId;
      setBuzzedTeamIdRef.current(responderId);
      setStatusRef.current(QuizStatus.Buzzed);
      hwRef.current.syncBuzzedOrLockedIn(winnerBoxId, hexColor);
      return true;
    },
    [
      statusRef,
      inputModeRef,
      lockedOutIdsRef,
      timerRef,
      playbackCtrlRef,
      gameFormatRef,
      boxesRef,
      boxAssignmentsRef,
      sessionTeamsRef,
      paletteColorsRef,
      setBuzzedTeamIdRef,
      setStatusRef,
      hwRef,
    ]
  );

  const handleOptionPick = useCallback(
    (optionId: string) => {
      const slide = currentSlideRef.current;
      if (!slide || slide.type !== QuizSlideType.Question) return;
      if (inputModeRef.current !== QuizInputMode.Choice) return;

      const resolution = resolveChoicePress({
        status: statusRef.current,
        slide,
        optionId,
        selectedOptionIds: selectedOptionIdsRef.current,
      });
      if (!resolution.accepted) return;

      setSelectedOptionIdsRef.current(resolution.nextSelectedOptionIds);

      if (resolution.action === "lock_in") {
        timerRef.current.pause();
        playbackCtrlRef.current.pause();
        soundEngine.playSfx(SoundEffectType.Buzzer);
        setStatusRef.current(QuizStatus.LockedIn);
        const boxId = mappedOptionBoxesRef.current[optionId] ?? null;
        const hexColor = optionColorsRef.current[optionId] ?? DEFAULT_BOX_COLOR_HEX;
        lastWinningBoxIdRef.current = boxId;
        hwRef.current.syncBuzzedOrLockedIn(boxId, hexColor);
      } else if (resolution.action === "toggle") {
        const boxId = mappedOptionBoxesRef.current[optionId];
        if (boxId !== undefined) {
          const isSelected = resolution.nextSelectedOptionIds.includes(optionId);
          const optionHex = optionColorsRef.current[optionId] ?? DEFAULT_BOX_COLOR_HEX;
          hwRef.current.toggleChoiceLed(boxId, optionHex, isSelected);
        }
      }
    },
    [
      currentSlideRef,
      inputModeRef,
      statusRef,
      selectedOptionIdsRef,
      setSelectedOptionIdsRef,
      timerRef,
      playbackCtrlRef,
      setStatusRef,
      mappedOptionBoxesRef,
      optionColorsRef,
      hwRef,
    ]
  );

  const handleCorrect = useCallback(() => {
    if (hasAdjudicatedSlideRef.current) return;
    const program = activeProgramRef.current;
    const slide = currentSlideRef.current;
    const responderId = buzzedTeamIdRef.current;
    if (!program || !slide || slide.type !== QuizSlideType.Question || !responderId) return;

    hasAdjudicatedSlideRef.current = true;
    if (program.pointsEnabled) {
      awardScoreRef.current(responderId, getSlidePoints(slide, program));
    }
    soundEngine.playSfx(SoundEffectType.Correct);
    setIsLastSlideCorrectRef.current(true);

    if (program.autoRevealOnCorrect) {
      enterRevealAnswer(
        true,
        slide,
        selectedOptionIdsRef.current,
        lastWinningBoxIdRef.current
      );
    } else {
      setBuzzedTeamIdRef.current(null);
      hwRef.current.syncReveal(
        slide,
        true,
        selectedOptionIdsRef.current,
        mappedOptionBoxesRef.current,
        lastWinningBoxIdRef.current
      );
    }
  }, [
    activeProgramRef,
    currentSlideRef,
    buzzedTeamIdRef,
    awardScoreRef,
    setIsLastSlideCorrectRef,
    setBuzzedTeamIdRef,
    enterRevealAnswer,
    selectedOptionIdsRef,
    hwRef,
    mappedOptionBoxesRef,
  ]);

  const handleIncorrect = useCallback(() => {
    if (hasAdjudicatedSlideRef.current) return;
    const program = activeProgramRef.current;
    const slide = currentSlideRef.current;
    const responderId = buzzedTeamIdRef.current;
    if (!program || !slide || slide.type !== QuizSlideType.Question || !responderId) return;

    const penalty = getSlidePenalty(slide, program);
    if (program.pointsEnabled && penalty > 0) {
      awardScoreRef.current(responderId, -penalty);
    }

    const nextLocked = lockedOutIdsRef.current.includes(responderId)
      ? lockedOutIdsRef.current
      : [...lockedOutIdsRef.current, responderId];

    setLockedOutIdsRef.current(nextLocked);
    setBuzzedTeamIdRef.current(null);
    setIsLastSlideCorrectRef.current(false);
    soundEngine.playSfx(SoundEffectType.Incorrect);

    const anyRemaining = areAnyUnlockedRespondersRemaining({
      gameFormat: gameFormatRef.current,
      sessionTeams: sessionTeamsRef.current,
      boxAssignments: boxAssignmentsRef.current,
      boxes: boxesRef.current,
      lockedOutIds: nextLocked,
    });

    if (!anyRemaining) {
      hasAdjudicatedSlideRef.current = true;
      enterRevealAnswer(
        false,
        slide,
        selectedOptionIdsRef.current,
        lastWinningBoxIdRef.current
      );
      return;
    }

    hwRef.current.syncForState(
      QuizStatus.ShowQuestion,
      slide,
      selectedOptionIdsRef.current,
      nextLocked,
      mappedOptionBoxesRef.current,
      optionColorsRef.current
    );
  }, [
    activeProgramRef,
    currentSlideRef,
    buzzedTeamIdRef,
    awardScoreRef,
    lockedOutIdsRef,
    setLockedOutIdsRef,
    setBuzzedTeamIdRef,
    setIsLastSlideCorrectRef,
    gameFormatRef,
    sessionTeamsRef,
    boxAssignmentsRef,
    boxesRef,
    enterRevealAnswer,
    selectedOptionIdsRef,
    hwRef,
    mappedOptionBoxesRef,
    optionColorsRef,
  ]);

  const nextSlide = useCallback(() => {
    const program = activeProgramRef.current;
    if (!program || program.slides.length === 0) return;

    const nextIdx = slideIndexRef.current + 1;
    if (nextIdx >= program.slides.length) {
      timerRef.current.clear();
      playbackCtrlRef.current.reset();
      setBuzzedTeamIdRef.current(null);
      setSelectedOptionIdsRef.current([]);
      setLockedOutIdsRef.current([]);
      setStatusRef.current(QuizStatus.Finished);
      soundEngine.playSfx(SoundEffectType.RoundWin);
      hwRef.current.syncResetToStandby();
      return;
    }

    loadSlideAtIndex(nextIdx);
  }, [
    activeProgramRef,
    slideIndexRef,
    timerRef,
    playbackCtrlRef,
    setBuzzedTeamIdRef,
    setSelectedOptionIdsRef,
    setLockedOutIdsRef,
    setStatusRef,
    hwRef,
    loadSlideAtIndex,
  ]);

  const prevSlide = useCallback(() => {
    loadSlideAtIndex(Math.max(0, slideIndexRef.current - 1));
  }, [slideIndexRef, loadSlideAtIndex]);

  const goToSlide = useCallback(
    (index: number) => {
      loadSlideAtIndex(index);
    },
    [loadSlideAtIndex]
  );

  const resetQuiz = useCallback(() => {
    hasAdjudicatedSlideRef.current = false;
    lastWinningBoxIdRef.current = null;
    resetSharedScoreRef.current();
    timerRef.current.clear();
    playbackCtrlRef.current.reset();
    setStatusRef.current(QuizStatus.Idle);
    setSlideIndexRef.current(0);
    setSelectedOptionIdsRef.current([]);
    setBuzzedTeamIdRef.current(null);
    setLockedOutIdsRef.current([]);
    setShowLeaderboardRef.current(false);
    setIsLastSlideCorrectRef.current(null);
    hwRef.current.syncResetToStandby();
  }, [
    resetSharedScoreRef,
    timerRef,
    playbackCtrlRef,
    setStatusRef,
    setSlideIndexRef,
    setSelectedOptionIdsRef,
    setBuzzedTeamIdRef,
    setLockedOutIdsRef,
    setShowLeaderboardRef,
    setIsLastSlideCorrectRef,
    hwRef,
  ]);

  return {
    startQuiz,
    showQuestion,
    openInput,
    reopenInput,
    revealAnswer,
    lockAndReveal: revealAnswer,
    nextSlide,
    prevSlide,
    goToSlide,
    resetQuiz,
    handleCorrect,
    handleIncorrect,
    handleBuzz,
    handleOptionPick,
  };
}
export type { UseQuizHardwareBridgeOptions };
