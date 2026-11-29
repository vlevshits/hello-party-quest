import { lazy, Suspense, useMemo, useState } from "react";
import { HelpCircle, MonitorUp, Settings, Trophy } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { useDevicesActions } from "@/contexts/DevicesContext";
import { useGameSessionActions } from "@/contexts/GameSessionContext";
import { useT } from "@/contexts/I18nContext";
import { useLightingSettings } from "@/contexts/SettingsContext";
import { useShellUiActions } from "@/contexts/ShellUiContext";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import type { ModeAdminProps } from "@/modes/registry";
import { useQuizMode } from "@/modes/quiz";
import { ModalId, QuizInputMode, QuizScoringMode, QuizSlideType, QuizStatus } from "@/types/enums";
import { ModeHeader, useModeBridge } from "../shared";
import { QuizAdjudicationPanel } from "./QuizAdjudicationPanel";
import { QuizMediaBar } from "./QuizMediaBar";
import { QuizStagePanel } from "./QuizStagePanel";
import { QuizTimerPanel } from "./QuizTimerPanel";

const QuizProgramManagerModal = lazy(() =>
  import("../../QuizManager/quiz-program-manager-modal").then((m) => ({
    default: m.QuizProgramManagerModal,
  }))
);

export function QuizAdminControls({
  boxes = [],
  isMasterPaused = false,
}: ModeAdminProps) {
  const t = useT();
  const { selectedPaletteId } = useLightingSettings();
  const { reapplyStandbyColors } = useDevicesActions();
  const { setQuizProgramConfig } = useGameSessionActions();
  const { openModal } = useShellUiActions();
  const { sessionTeams, boxAssignments, gameFormat, activeTeamTurnId } =
    useTeamsState();
  const { updateTeamScore, autoAssignBoxes } = useTeamsActions();

  const teamBridge = useMemo(
    () => ({
      sessionTeams,
      boxAssignments,
      gameFormat,
      activeTeamTurnId,
      updateTeamScore,
    }),
    [sessionTeams, boxAssignments, gameFormat, activeTeamTurnId, updateTeamScore]
  );

  const quiz = useQuizMode({
    boxes,
    teamManager: teamBridge,
    selectedPaletteId: selectedPaletteId ?? undefined,
    isMasterPaused,
    onActiveProgramConfigChange: setQuizProgramConfig,
    onReapplyStandbyColors: reapplyStandbyColors,
  });

  const [isManagerOpen, setIsManagerOpen] = useState(false);

  useModeBridge({
    isRoundActive: quiz.isRoundActive,
    sync: { quiz: quiz.syncState },
  });

  const currentQuestion =
    quiz.currentSlide?.type === QuizSlideType.Question ? quiz.currentSlide : null;
  const isMultiSelectChoice = Boolean(
    currentQuestion &&
      (currentQuestion.options ?? []).filter((o) => o.isCorrect).length >= 2 &&
      !currentQuestion.allowSingleCorrectWin
  );

  const eligibleBoxes = useMemo(
    () => boxes.filter((b) => !b.isExcluded && !b.isOffline),
    [boxes]
  );
  const validTeamIds = useMemo(
    () => new Set(sessionTeams.map((team) => team.id)),
    [sessionTeams]
  );
  const assignedEligibleCount = useMemo(
    () =>
      eligibleBoxes.filter((b) => {
        const tid = boxAssignments[b.id];
        return Boolean(tid && validTeamIds.has(tid));
      }).length,
    [eligibleBoxes, boxAssignments, validTeamIds]
  );
  const isTeamBuzzerMode =
    (quiz.activeProgram?.inputMode ?? quiz.syncState.inputMode) === QuizInputMode.BuzzerRun &&
    !(quiz.pointsEnabled && quiz.scoringMode === QuizScoringMode.SharedScore);
  const requiredAssignedCount = Math.min(eligibleBoxes.length, sessionTeams.length);
  const isBuzzerMappingIncomplete =
    isTeamBuzzerMode &&
    (sessionTeams.length === 0 ||
      (eligibleBoxes.length > 0 && assignedEligibleCount < requiredAssignedCount));

  const setupGuard = useMemo(
    () => ({
      isMappingIncomplete: isBuzzerMappingIncomplete,
      hasTeams: sessionTeams.length > 0,
      hasEligibleBoxes: eligibleBoxes.length > 0,
    }),
    [isBuzzerMappingIncomplete, sessionTeams.length, eligibleBoxes.length]
  );

  const stageActions = useMemo(
    () => ({
      onStartQuiz: quiz.startQuiz,
      onOpenInput: quiz.openInput,
      onRevealAnswer: quiz.revealAnswer,
      onNextSlide: quiz.nextSlide,
      onPrevSlide: quiz.prevSlide,
      onGoToSlide: quiz.goToSlide,
      onResetQuiz: quiz.resetQuiz,
      onAutoAssignBoxes: () => {
        void autoAssignBoxes(boxes);
      },
      onOpenTeams: () => openModal(ModalId.Teams),
    }),
    [
      quiz.startQuiz,
      quiz.openInput,
      quiz.revealAnswer,
      quiz.nextSlide,
      quiz.prevSlide,
      quiz.goToSlide,
      quiz.resetQuiz,
      autoAssignBoxes,
      boxes,
      openModal,
    ]
  );

  const timerState = useMemo(
    () => ({
      status: quiz.status,
      timerEnabled: quiz.timerEnabled,
      timerDurationMs: quiz.timerDurationMs,
      displayRemainingMs: quiz.displayRemainingMs,
      isTimerRunning: quiz.isTimerRunning,
    }),
    [
      quiz.status,
      quiz.timerEnabled,
      quiz.timerDurationMs,
      quiz.displayRemainingMs,
      quiz.isTimerRunning,
    ]
  );

  const timerActions = useMemo(
    () => ({
      onPauseTimer: quiz.pauseTimer,
      onResumeTimer: quiz.resumeTimer,
      onResetTimer: quiz.resetTimer,
      onAddSeconds: quiz.addTimerSeconds,
      onReopenInput: quiz.reopenInput,
    }),
    [quiz.pauseTimer, quiz.resumeTimer, quiz.resetTimer, quiz.addTimerSeconds, quiz.reopenInput]
  );

  const adjudicationState = useMemo(
    () => ({
      inputMode: quiz.syncState.inputMode,
      scoringMode: quiz.scoringMode,
      pointsEnabled: quiz.pointsEnabled,
      sharedScore: quiz.sharedScore,
      status: quiz.status,
      slide: quiz.currentSlide,
      boxes,
      buzzedTeamId: quiz.buzzedTeamId,
      lockedOutIds: quiz.lockedOutIds,
      selectedOptionIds: quiz.selectedOptionIds,
      mappedOptionBoxes: quiz.mappedOptionBoxes,
      optionColors: quiz.optionColors,
      sessionTeams,
      activeTeamTurnId,
      isSlideAdjudicated: quiz.isLastSlideCorrect !== null,
    }),
    [
      quiz.syncState.inputMode,
      quiz.scoringMode,
      quiz.pointsEnabled,
      quiz.sharedScore,
      quiz.status,
      quiz.currentSlide,
      boxes,
      quiz.buzzedTeamId,
      quiz.lockedOutIds,
      quiz.selectedOptionIds,
      quiz.mappedOptionBoxes,
      quiz.optionColors,
      sessionTeams,
      activeTeamTurnId,
      quiz.isLastSlideCorrect,
    ]
  );

  const adjudicationActions = useMemo(
    () => ({
      onCorrect: quiz.handleCorrect,
      onIncorrect: quiz.handleIncorrect,
      onReopenInput: quiz.reopenInput,
      onBuzz: quiz.handleBuzz,
      onPickOption: quiz.handleOptionPick,
      onAdjustScore: quiz.adjustScore,
      onOpenTeams: () => openModal(ModalId.Teams),
    }),
    [
      quiz.handleCorrect,
      quiz.handleIncorrect,
      quiz.reopenInput,
      quiz.handleBuzz,
      quiz.handleOptionPick,
      quiz.adjustScore,
      openModal,
    ]
  );

  const managerActions = useMemo(
    () => ({
      onSelectProgram: quiz.selectProgram,
      onCreateProgram: quiz.createProgram,
      onSaveProgram: quiz.saveProgram,
      onDuplicateProgram: quiz.duplicateProgram,
      onDeleteProgram: quiz.deleteProgram,
      onImportProgram: quiz.importProgram,
      onResetDemos: quiz.resetBuiltInDemos,
    }),
    [
      quiz.selectProgram,
      quiz.createProgram,
      quiz.saveProgram,
      quiz.duplicateProgram,
      quiz.deleteProgram,
      quiz.importProgram,
      quiz.resetBuiltInDemos,
    ]
  );

  const showTimerPanel =
    quiz.timerEnabled &&
    (quiz.timerDurationMs > 0 || quiz.status === QuizStatus.TimeUp);
  const showMediaBar = Boolean(
    quiz.currentSlide?.media ||
      (quiz.currentSlide?.type === QuizSlideType.Question &&
        quiz.currentSlide.revealMedia)
  );

  return (
    <div className="flex flex-col gap-3">
      <ModeHeader
        icon={<HelpCircle />}
        title={t("modeQuiz")}
        subtitle={quiz.activeProgram?.title}
        tone="indigo"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              wrapperClassName="w-full sm:w-48 min-w-[160px]"
              aria-label={t("quizSelectProgram")}
              disabled={quiz.isRoundActive}
              value={quiz.activeProgramId ?? ""}
              onChange={(e) => quiz.selectProgram(e.target.value)}
            >
              {quiz.programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.title}
                </option>
              ))}
            </Select>

            {quiz.pointsEnabled && quiz.scoringMode !== QuizScoringMode.SharedScore && (
              <>
                <Button
                  type="button"
                  variant={quiz.showLeaderboard ? "primary" : "outline"}
                  size="sm"
                  onClick={quiz.toggleLeaderboard}
                  className={
                    quiz.showLeaderboard
                      ? "gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
                      : "gap-1.5"
                  }
                >
                  <MonitorUp className="w-4 h-4" />
                  <span>
                    {quiz.showLeaderboard
                      ? t("quizHideLeaderboard")
                      : t("quizProjectLeaderboard")}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openModal(ModalId.Leaderboard)}
                  className="gap-1.5"
                >
                  <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>{t("quizOpenStandingsModal")}</span>
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsManagerOpen(true)}
              className="gap-1.5"
            >
              <Settings className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>{t("quizManagePrograms")}</span>
            </Button>
          </div>
        }
      />

      <QuizStagePanel
        status={quiz.status}
        inputMode={quiz.activeProgram?.inputMode ?? quiz.syncState.inputMode}
        slides={quiz.activeProgram?.slides ?? []}
        slideIndex={quiz.slideIndex}
        isInsufficientBoxes={quiz.isInsufficientBoxes}
        isMultiSelectChoice={isMultiSelectChoice}
        setupGuard={setupGuard}
        actions={stageActions}
      />

      {(showTimerPanel || showMediaBar) && (
        <div
          className={
            showTimerPanel && showMediaBar
              ? "grid grid-cols-1 lg:grid-cols-2 gap-3 items-start"
              : "flex flex-col gap-3"
          }
        >
          {showTimerPanel && (
            <QuizTimerPanel timer={timerState} actions={timerActions} />
          )}

          {showMediaBar && (
            <QuizMediaBar
              slide={quiz.currentSlide}
              playback={quiz.playback}
              onPlay={quiz.playMedia}
              onPause={quiz.pauseMedia}
              onSeek={quiz.seekMedia}
              onReplay={quiz.replayMedia}
              onSwitchTrack={quiz.switchMediaTrack}
            />
          )}
        </div>
      )}

      <QuizAdjudicationPanel
        state={adjudicationState}
        actions={adjudicationActions}
      />

      {isManagerOpen && (
        <Suspense fallback={null}>
          <QuizProgramManagerModal
            isOpen={isManagerOpen}
            onClose={() => setIsManagerOpen(false)}
            programs={quiz.programs}
            activeProgramId={quiz.activeProgramId}
            actions={managerActions}
          />
        </Suspense>
      )}
    </div>
  );
}

export { QuizAdminControls as AdminControls };
