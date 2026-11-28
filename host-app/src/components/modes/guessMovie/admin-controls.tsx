import { useMemo, useState, lazy, Suspense } from "react";
import { Film, RotateCcw, Settings, Timer } from "lucide-react";
import { useGuessMovieMode } from "@/modes/guessMovie";
import { Button } from "@/components/ui";
import { GuessMovieStatus, GameStateSync, ButtonBox } from "@/modes/types";
import { useT } from "@/contexts/I18nContext";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { ModeHeader, useModeBridge } from "../shared";
import { SetupPanel } from "./SetupPanel";
import { RoundPanel } from "./RoundPanel";
import { TeamPanel } from "./TeamPanel";

const MovieManagerModal = lazy(() =>
  import("../../MovieManager/movie-manager-modal").then((m) => ({
    default: m.MovieManagerModal,
  }))
);

interface GuessMovieAdminControlsProps {
  boxes?: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${minutes.toString().padStart(2, "0")}:${seconds
    .toString()
    .padStart(2, "0")}.${tenths}`;
}

export function GuessMovieAdminControls({
  boxes = [],
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: GuessMovieAdminControlsProps) {
  const t = useT();
  const { sessionTeams, boxAssignments } = useTeamsState();
  const { updateTeamScore } = useTeamsActions();
  const teamQuizBridge = useMemo(
    () => ({ sessionTeams, boxAssignments, updateTeamScore }),
    [sessionTeams, boxAssignments, updateTeamScore]
  );
  const {
    gameState,
    currentMovie,
    stagePoints,
    nextStage,
    handleCorrect,
    handleIncorrect,
    nextMovie,
    resetMovie,
    resetGame,
    addMovie,
    updateMovie,
    removeMovie,
    createCustomList,
    updateCustomList,
    deleteCustomList,
    setSelectedListId,
    setTotalRounds,
    setSelectedCategory,
    startMovieSession,
    exportMoviesToJson,
    importMoviesFromJson,
  } = useGuessMovieMode({ boxes, teamManager: teamQuizBridge, isMasterPaused });

  const [isManagerOpen, setIsManagerOpen] = useState(false);

  const {
    movies,
    allMovies,
    customLists,
    selectedListId,
    currentMovieIndex,
    currentStage,
    status,
    activeTeamId,
    teams,
    elapsedTimeMs,
    totalRounds,
    selectedCategory,
  } = gameState;

  const isActive =
    status === GuessMovieStatus.Guessing ||
    status === GuessMovieStatus.Buzzed ||
    status === GuessMovieStatus.MovieSuccess ||
    status === GuessMovieStatus.MovieFailed;

  useModeBridge({
    isRoundActive: isActive,
    sync: { guessMovie: gameState },
    onRoundActiveChange,
    onGameStateChange,
  });

  const revealCount = currentStage === 1 ? 3 : currentStage === 2 ? 4 : 5;

  const setupActions = useMemo(
    () => ({
      onSelectListId: setSelectedListId,
      onSelectCategory: setSelectedCategory,
      onTotalRoundsChange: setTotalRounds,
      onStart: startMovieSession,
    }),
    [setSelectedListId, setSelectedCategory, setTotalRounds, startMovieSession]
  );

  const roundActions = useMemo(
    () => ({
      onNextStage: nextStage,
      onNextMovie: nextMovie,
      onResetMovie: resetMovie,
    }),
    [nextStage, nextMovie, resetMovie]
  );

  return (
    <div className="flex flex-col gap-5">
      <ModeHeader
        icon={<Film />}
        title={t("modeGuessMovie")}
        tone="rose"
        rightSlot={
          <>
            {status !== GuessMovieStatus.Idle && (
              <div className="flex items-center gap-1.5 min-h-11 px-3 py-1.5 bg-muted/60 dark:bg-zinc-950/80 border border-border rounded-xl text-xs font-mono text-foreground">
                <Timer className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 animate-pulse" />
                <span>{formatTime(elapsedTimeMs)}</span>
              </div>
            )}

            {status !== GuessMovieStatus.Idle && (
              <Button
                variant="outline"
                size="sm"
                onClick={resetGame}
                className="min-h-11 gap-1.5 font-semibold text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 border-red-500/30 hover:bg-red-500/10 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t("resetGame")}</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsManagerOpen(true)}
              className="min-h-11 gap-2 font-semibold text-xs cursor-pointer"
            >
              <Settings className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>{t("manageMovies")}</span>
            </Button>
          </>
        }
      />

      {status === GuessMovieStatus.Idle && (
        <SetupPanel
          selectedListId={selectedListId}
          customLists={customLists}
          selectedCategory={selectedCategory}
          totalRounds={totalRounds}
          allMoviesCount={allMovies.length}
          canStart={boxes.length > 0}
          actions={setupActions}
        />
      )}

      {status !== GuessMovieStatus.Idle && (
        <RoundPanel
          currentStage={currentStage}
          stagePoints={stagePoints}
          revealCount={revealCount}
          currentMovie={currentMovie}
          currentMovieIndex={currentMovieIndex}
          totalMovies={movies.length}
          status={status}
          actions={roundActions}
        />
      )}

      {status !== GuessMovieStatus.Idle && (
        <TeamPanel
          teams={teams}
          activeTeamId={activeTeamId}
          isBuzzed={status === GuessMovieStatus.Buzzed}
          stagePoints={stagePoints}
          onCorrect={handleCorrect}
          onIncorrect={handleIncorrect}
        />
      )}

      {isManagerOpen && (
        <Suspense fallback={null}>
          <MovieManagerModal
            isOpen={isManagerOpen}
            onClose={() => setIsManagerOpen(false)}
            movies={allMovies}
            customLists={customLists}
            onAddMovie={addMovie}
            onUpdateMovie={updateMovie}
            onRemoveMovie={removeMovie}
            onCreateCustomList={createCustomList}
            onUpdateCustomList={updateCustomList}
            onDeleteCustomList={deleteCustomList}
            onExportJson={exportMoviesToJson}
            onImportJson={importMoviesFromJson}
          />
        </Suspense>
      )}
    </div>
  );
}

export { GuessMovieAdminControls as AdminControls };
