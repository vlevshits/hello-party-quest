import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_PALETTE_ID } from "@/constants";
import { getDistinctPaletteColors } from "@/data/palettes";
import { useButtonEvent } from "@/hooks/infra/useButtonEvent";
import { useLatest } from "@/hooks/infra/useLatest";
import type { QuizSlide, QuizSyncState } from "@/modes/types";
import { soundEngine } from "@/services/soundEngine";
import {
  BoxEventStatus,
  GameFormat,
  OperatingMode,
  QuizInputMode,
  QuizMediaTrack,
  QuizScoringMode,
  QuizSlideLayout,
  QuizFontFamily,
  QuizSlideType,
  QuizStatus,
  SoundEffectType,
} from "@/types/enums";
import {
  buildOptionColors,
  computeQuizLeaderboard,
  mapBoxesToOptions,
  resolveBuzzerPress,
} from "./engine";
import type { UseQuizModeOptions, UseQuizModeState } from "./types";
import { useQuizHardwareBridge } from "./useQuizHardwareBridge";
import { useQuizPlayback } from "./useQuizPlayback";
import { useQuizPrograms } from "./useQuizPrograms";
import { useQuizRoundActions } from "./useQuizRoundActions";
import { useQuizScoring } from "./useQuizScoring";
import { useQuizTimer } from "./useQuizTimer";

export * from "./types";
export * from "./fonts";
export * from "./engine";
export * from "./defaults";
export * from "./useQuizPrograms";
export * from "./useQuizTimer";
export * from "./useQuizPlayback";
export * from "./useQuizScoring";
export * from "./useQuizHardwareBridge";
export * from "./useQuizRoundActions";
export * from "./useResolvedQuizMedia";

export function useQuizMode({
  boxes = [],
  teamManager,
  selectedPaletteId = DEFAULT_PALETTE_ID,
  isMasterPaused = false,
  onActiveInputModeChange,
  onActiveProgramConfigChange,
  onReapplyStandbyColors,
}: UseQuizModeOptions = {}): UseQuizModeState {

  const {
    programs,
    activeProgram,
    activeProgramId,
    isLoaded: isProgramsLoaded,
    selectProgram,
    createProgram,
    saveProgram,
    duplicateProgram,
    deleteProgram,
    importProgram,
    resetBuiltInDemos,
  } = useQuizPrograms({
    onActiveInputModeChange,
    onActiveProgramConfigChange,
  });

  const [status, setStatus] = useState<QuizStatus>(QuizStatus.Idle);
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [buzzedTeamId, setBuzzedTeamId] = useState<string | null>(null);
  const [lockedOutIds, setLockedOutIds] = useState<string[]>([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [isLastSlideCorrect, setIsLastSlideCorrect] = useState<boolean | null>(null);

  const wasTimerRunningBeforeMasterPauseRef = useRef(false);
  const inputMode = activeProgram?.inputMode ?? QuizInputMode.BuzzerRun;
  const scoringMode = activeProgram?.scoringMode ?? QuizScoringMode.Teams;
  const pointsEnabled = activeProgram?.pointsEnabled ?? true;
  const timerEnabled =
    activeProgram?.timerEnabled ??
    (activeProgram ? activeProgram.defaultTimerSeconds > 0 : false);
  const isSharedScoreActive =
    pointsEnabled && scoringMode === QuizScoringMode.SharedScore;
  const effectiveFormat = isSharedScoreActive ? GameFormat.Solo : GameFormat.Team;
  const paletteColors = useMemo(
    () => getDistinctPaletteColors(selectedPaletteId),
    [selectedPaletteId]
  );

  const scoring = useQuizScoring({
    scoringMode,
    pointsEnabled,
    sessionTeams: teamManager?.sessionTeams,
    updateTeamScore: teamManager?.updateTeamScore,
  });

  useEffect(() => {
    if (!pointsEnabled || scoringMode === QuizScoringMode.SharedScore) {
      setShowLeaderboard(false);
    }
  }, [pointsEnabled, scoringMode]);

  const hw = useQuizHardwareBridge({
    boxes,
    sessionTeams: teamManager?.sessionTeams ?? [],
    boxAssignments: teamManager?.boxAssignments ?? {},
    gameFormat: effectiveFormat,
    inputMode,
    isMasterPaused,
    onReapplyStandbyColors,
  });

  const totalSlides = activeProgram?.slides.length ?? 0;
  const currentSlide: QuizSlide | null =
    activeProgram && status !== QuizStatus.Idle && status !== QuizStatus.Finished
      ? activeProgram.slides[slideIndex] ?? null
      : null;

  const currentQuestionOptions = useMemo(
    () =>
      currentSlide && currentSlide.type === QuizSlideType.Question
        ? currentSlide.options ?? []
        : [],
    [currentSlide]
  );

  const { mappedOptionBoxes, boxIdToOptionId, isInsufficientBoxes } = useMemo(
    () => mapBoxesToOptions(boxes, currentQuestionOptions),
    [boxes, currentQuestionOptions]
  );

  const optionColors = useMemo(
    () => buildOptionColors(currentQuestionOptions, paletteColors),
    [currentQuestionOptions, paletteColors]
  );

  const statusRef = useLatest(status);
  const currentSlideRef = useLatest(currentSlide);
  const teamManagerRef = useLatest(teamManager);
  const lockedOutIdsRef = useLatest(lockedOutIds);
  const isMasterPausedRef = useLatest(isMasterPaused);
  const effectiveFormatRef = useLatest(effectiveFormat);
  const scoringModeRef = useLatest(scoringMode);
  const pointsEnabledRef = useLatest(pointsEnabled);
  const inputModeRef = useLatest(inputMode);
  const boxIdToOptionIdRef = useLatest(boxIdToOptionId);
  const hwRef = useLatest(hw);

  const playbackCtrl = useQuizPlayback();
  const playbackCtrlRef = useLatest(playbackCtrl);

  const handleTimerExpire = useCallback(() => {
    if (statusRef.current !== QuizStatus.InputOpen) return;
    setStatus(QuizStatus.TimeUp);
    soundEngine.playSfx(SoundEffectType.TimerTick);
    hwRef.current.syncTimeUp();
  }, [statusRef, hwRef]);

  const timer = useQuizTimer({ onExpire: handleTimerExpire });
  const timerRef = useLatest(timer);

  const prevMasterPausedRef = useRef(isMasterPaused);
  useEffect(() => {
    const wasPaused = prevMasterPausedRef.current;
    prevMasterPausedRef.current = isMasterPaused;
    if (isMasterPaused === wasPaused) return;

    if (isMasterPaused) {
      wasTimerRunningBeforeMasterPauseRef.current = timerRef.current.isTimerRunning;
      timerRef.current.pause();
      playbackCtrlRef.current.freezeForMasterPause();
    } else {
      if (
        wasTimerRunningBeforeMasterPauseRef.current &&
        statusRef.current === QuizStatus.InputOpen
      ) {
        timerRef.current.start();
      }
      wasTimerRunningBeforeMasterPauseRef.current = false;
      playbackCtrlRef.current.resumeFromMasterPause();
    }
  }, [isMasterPaused, timerRef, playbackCtrlRef, statusRef]);

  const actions = useQuizRoundActions({
    activeProgram,
    currentSlide,
    status,
    slideIndex,
    isMasterPaused,
    selectedOptionIds,
    buzzedTeamId,
    lockedOutIds,
    isLastSlideCorrect,
    boxes,
    sessionTeams: teamManager?.sessionTeams ?? [],
    boxAssignments: teamManager?.boxAssignments ?? {},
    activeTeamTurnId: teamManager?.activeTeamTurnId ?? null,
    gameFormat: effectiveFormat,
    inputMode,
    scoringMode,
    paletteColors,
    mappedOptionBoxes,
    optionColors,
    timer,
    playbackCtrl,
    hw,
    awardScore: scoring.awardScore,
    resetSharedScore: scoring.resetSharedScore,
    setStatus,
    setSlideIndex,
    setSelectedOptionIds,
    setBuzzedTeamId,
    setLockedOutIds,
    setShowLeaderboard,
    setIsLastSlideCorrect,
  });

  const actionsRef = useLatest(actions);

  useButtonEvent((payload) => {
    if (payload.status !== BoxEventStatus.Pressed) return;
    if (isMasterPausedRef.current || statusRef.current !== QuizStatus.InputOpen) return;

    if (inputModeRef.current === QuizInputMode.BuzzerRun) {
      const tm = teamManagerRef.current;
      const resolution = resolveBuzzerPress({
        status: statusRef.current,
        boxId: payload.box_id,
        gameFormat: effectiveFormatRef.current,
        boxAssignments: tm?.boxAssignments ?? {},
        sessionTeams: tm?.sessionTeams ?? [],
        lockedOutIds: lockedOutIdsRef.current,
      });
      if (resolution.accepted && resolution.responderId) {
        actionsRef.current.handleBuzz(resolution.responderId, payload.box_id);
      }
      return;
    }

    const optionId = boxIdToOptionIdRef.current[payload.box_id];
    if (optionId) {
      actionsRef.current.handleOptionPick(optionId);
    }
  });

  const addTimerSeconds = useCallback(
    (seconds: number) => {
      timerRef.current.addTime(seconds * 1000);
    },
    [timerRef]
  );

  const switchMediaTrack = useCallback(
    (track: QuizMediaTrack) => {
      const slide = currentSlideRef.current;
      if (!slide) {
        playbackCtrlRef.current.setTrackAndAsset(track, null, false);
        return;
      }
      const asset =
        track === QuizMediaTrack.Reveal && slide.type === QuizSlideType.Question
          ? slide.revealMedia
          : slide.media;
      playbackCtrlRef.current.setTrackAndAsset(track, asset?.id ?? null, false);
    },
    [currentSlideRef, playbackCtrlRef]
  );

  const toggleLeaderboard = useCallback(() => {
    if (
      !pointsEnabledRef.current ||
      scoringModeRef.current === QuizScoringMode.SharedScore
    ) {
      setShowLeaderboard(false);
      return;
    }
    setShowLeaderboard((prev) => !prev);
  }, [pointsEnabledRef, scoringModeRef]);

  const podiumEntries = useMemo(
    () =>
      pointsEnabled
        ? computeQuizLeaderboard(scoringMode, teamManager?.sessionTeams ?? [])
        : [],
    [pointsEnabled, scoringMode, teamManager?.sessionTeams]
  );

  const optionsVisible = useMemo(() => {
    if (!currentSlide || currentSlide.type !== QuizSlideType.Question) return false;
    if (!activeProgram?.hideOptionsUntilInputOpen) return true;
    return status !== QuizStatus.ShowQuestion;
  }, [currentSlide, activeProgram?.hideOptionsUntilInputOpen, status]);

  const syncState: QuizSyncState = useMemo(
    () => ({
      programId: activeProgram?.id ?? null,
      programTitle: activeProgram?.title ?? "",
      inputMode,
      scoringMode,
      pointsEnabled,
      timerEnabled,
      sharedScore: scoring.sharedScore,
      status,
      slideIndex,
      totalSlides,
      currentSlide,
      backgroundAsset:
        currentSlide?.background ?? activeProgram?.defaultBackground ?? null,
      slideLayout:
        currentSlide?.layout ??
        activeProgram?.defaultLayout ??
        QuizSlideLayout.ClassicTop,
      slideFont:
        currentSlide?.font ??
        activeProgram?.defaultFont ??
        QuizFontFamily.System,
      optionsVisible,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds,
      buzzedTeamId,
      lockedOutIds,
      timerDurationMs: timerEnabled ? timer.timerDurationMs : 0,
      timerRemainingMs: timerEnabled ? timer.timerRemainingMs : 0,
      timerAnchorAt: timerEnabled ? timer.timerAnchorAt : null,
      playback: playbackCtrl.playback,
      showLeaderboard:
        pointsEnabled && scoringMode !== QuizScoringMode.SharedScore
          ? showLeaderboard
          : false,
      isLastSlideCorrect,
      podiumEntries,
    }),
    [
      activeProgram?.id,
      activeProgram?.title,
      activeProgram?.defaultBackground,
      activeProgram?.defaultLayout,
      activeProgram?.defaultFont,
      inputMode,
      scoringMode,
      pointsEnabled,
      timerEnabled,
      scoring.sharedScore,
      status,
      slideIndex,
      totalSlides,
      currentSlide,
      optionsVisible,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds,
      buzzedTeamId,
      lockedOutIds,
      timer.timerDurationMs,
      timer.timerRemainingMs,
      timer.timerAnchorAt,
      playbackCtrl.playback,
      showLeaderboard,
      isLastSlideCorrect,
      podiumEntries,
    ]
  );

  const isRoundActive =
    status !== QuizStatus.Idle && status !== QuizStatus.Finished;

  return {
    mode: OperatingMode.Quiz,
    programs,
    activeProgram,
    activeProgramId,
    isProgramsLoaded,
    status,
    slideIndex,
    totalSlides,
    currentSlide,
    optionsVisible,
    mappedOptionBoxes,
    boxIdToOptionId,
    optionColors,
    isInsufficientBoxes,
    selectedOptionIds,
    buzzedTeamId,
    lockedOutIds,
    timerDurationMs: timerEnabled ? timer.timerDurationMs : 0,
    timerRemainingMs: timerEnabled ? timer.timerRemainingMs : 0,
    timerAnchorAt: timerEnabled ? timer.timerAnchorAt : null,
    displayRemainingMs: timerEnabled ? timer.displayRemainingMs : 0,
    isTimerRunning: timerEnabled && timer.isTimerRunning,
    playback: playbackCtrl.playback,
    showLeaderboard:
      pointsEnabled && scoringMode !== QuizScoringMode.SharedScore
        ? showLeaderboard
        : false,
    isLastSlideCorrect,
    scoringMode,
    pointsEnabled,
    timerEnabled,
    sharedScore: scoring.sharedScore,
    podiumEntries,
    syncState,
    isRoundActive,

    selectProgram,
    createProgram,
    saveProgram,
    duplicateProgram,
    deleteProgram,
    importProgram,
    resetBuiltInDemos,

    ...actions,

    pauseTimer: timer.pause,
    resumeTimer: timer.start,
    resetTimer: timer.reset,
    addTimerSeconds,

    playMedia: playbackCtrl.play,
    pauseMedia: playbackCtrl.pause,
    seekMedia: playbackCtrl.seek,
    replayMedia: playbackCtrl.replay,
    switchMediaTrack,

    toggleLeaderboard,
    adjustScore: scoring.awardScore,
  };
}
