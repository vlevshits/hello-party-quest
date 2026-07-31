import { useEffect, useState } from "react";
import {
  Film,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Settings,
  Lock,
  Trophy,
  HelpCircle,
  Timer,
  Shuffle,
  Sparkles,
  FolderHeart
} from "lucide-react";
import { useGuessMovieMode } from "../../../modes/guessMovie";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import {
  GuessMovieStatus,
  GameStateSync,
  ButtonBox,
  MovieCategory
} from "../../../modes/types";
import { MovieManagerModal } from "../../MovieManager/movie-manager-modal";

interface GuessMovieAdminControlsProps {
  boxes?: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function GuessMovieAdminControls({
  boxes = [],
  t,
  language,
  onRoundActiveChange,
  onGameStateChange
}: GuessMovieAdminControlsProps) {
  const {
    gameState,
    currentMovie,
    stagePoints,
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
    setRandomizeOrder,
    startMovieSession,
    exportMoviesToJson,
    importMoviesFromJson
  } = useGuessMovieMode({ boxes });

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
    randomizeOrder
  } = gameState;

  const isActive =
    status === GuessMovieStatus.Guessing ||
    status === GuessMovieStatus.Buzzed ||
    status === GuessMovieStatus.MovieSuccess ||
    status === GuessMovieStatus.MovieFailed;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      guessMovieState: gameState
    });
  }, [gameState, onGameStateChange]);

  // Format stopwatch elapsed time
  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}.${tenths}`;
  };

  const activeTeam = activeTeamId ? teams[activeTeamId] : null;

  // Number of emojis revealed for current stage
  const revealCount = currentStage === 1 ? 3 : currentStage === 2 ? 4 : 5;

  return (
    <div className="flex flex-col gap-5">
      {/* Mode Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <Film className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-zinc-100">{t("modeGuessMovie")}</h4>
            <span className="text-[10px] text-zinc-500 font-mono">
              {t("movieLabel")} {currentMovieIndex + 1} / {movies.length} ({allMovies.length} total)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Stopwatch metric readout */}
          <div className="flex items-center gap-1.5 px-3 py-1 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs font-mono text-zinc-300">
            <Timer className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
            <span>{formatTime(elapsedTimeMs)}</span>
          </div>

          <StatusBadge
            variant={
              status === GuessMovieStatus.MovieSuccess
                ? "winner"
                : status === GuessMovieStatus.MovieFailed
                ? "danger"
                : status === GuessMovieStatus.Buzzed
                ? "warning"
                : status === GuessMovieStatus.Guessing
                ? "info"
                : "neutral"
            }
            pulse={status === GuessMovieStatus.Guessing || status === GuessMovieStatus.Buzzed}
            label={
              status === GuessMovieStatus.MovieSuccess
                ? t("movieSuccess")
                : status === GuessMovieStatus.MovieFailed
                ? t("movieFailed")
                : status === GuessMovieStatus.Buzzed
                ? t("buzzedIn")
                : status === GuessMovieStatus.Guessing
                ? t("statusActive")
                : t("statusIdle")
            }
          />

          <button
            onClick={() => setIsManagerOpen(true)}
            className="p-1.5 rounded-xl bg-zinc-950/60 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-all cursor-pointer"
            title={t("manageMovies")}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Session Setup Options (Before Game Starts or in Idle) */}
      {status === GuessMovieStatus.Idle && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3">
          <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {t("sessionConfiguration")}
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {/* Playlist Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-zinc-500 font-mono flex items-center gap-1">
                <FolderHeart className="w-3 h-3 text-rose-400" />
                {t("selectList")}
              </label>
              <select
                value={selectedListId || "all"}
                onChange={(e) => setSelectedListId(e.target.value === "all" ? null : e.target.value)}
                className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-rose-500/60"
              >
                <option value="all">{t("allMoviesList")}</option>
                {customLists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {language === "ru" && l.name_ru ? l.name_ru : l.name} ({l.movieIds.length})
                  </option>
                ))}
              </select>
            </div>

            {/* Category Subset Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-zinc-500 font-mono">{t("categoryFilter")}</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as MovieCategory)}
                className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-rose-500/60"
              >
                <option value="all">{t("catAll")}</option>
                <option value="movie">{t("catMovies")}</option>
                <option value="series">{t("catSeries")}</option>
                <option value="cartoon">{t("catCartoons")}</option>
              </select>
            </div>

            {/* Total Rounds Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-zinc-500 font-mono">{t("totalRounds")}</label>
              <select
                value={totalRounds}
                onChange={(e) => setTotalRounds(parseInt(e.target.value, 10))}
                className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-rose-500/60 font-mono"
              >
                <option value={5}>5 {t("rounds")}</option>
                <option value={10}>10 {t("rounds")}</option>
                <option value={15}>15 {t("rounds")}</option>
                <option value={20}>20 {t("rounds")}</option>
                <option value={allMovies.length}>{t("catAll")} ({allMovies.length})</option>
              </select>
            </div>

            {/* Random Order Toggle */}
            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => setRandomizeOrder(!randomizeOrder)}
                className={`flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  randomizeOrder
                    ? "bg-rose-500/20 border-rose-500/50 text-rose-300"
                    : "bg-zinc-950 border-zinc-800 text-zinc-400"
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{t("randomizeOrder")}</span>
              </button>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={startMovieSession}
            className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer mt-1"
          >
            <Play className="w-4 h-4 fill-current" /> {t("startSession")}
          </Button>
        </div>
      )}

      {/* Main Game Stage Card (Only active when session has started) */}
      {status !== GuessMovieStatus.Idle && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-4">
          {/* Stage & Points Indicator */}
          <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider font-sans text-zinc-500">
                {t("stageLabel")} {currentStage} / 3
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold font-mono">
                +{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")}
              </span>
            </div>

            <span className="text-[10px] text-zinc-400 font-mono">
              {t("emojisDisplayed")}: {revealCount} / {currentMovie?.emojis.length || 5}
            </span>
          </div>

          {/* Emojis Cards Display */}
          <div className="flex items-center justify-center gap-3 py-2">
            {currentMovie?.emojis.map((emoji, idx) => {
              const isRevealed = idx < revealCount;
              return (
                <div
                  key={idx}
                  className={`w-14 h-16 rounded-2xl border flex items-center justify-center text-3xl shadow-lg transition-all duration-300 ${
                    isRevealed
                      ? "bg-zinc-900 border-rose-500/50 shadow-rose-950/20 scale-100 animate-in zoom-in-50"
                      : "bg-zinc-950/60 border-zinc-800/80 opacity-30 scale-95"
                  }`}
                >
                  {isRevealed ? (
                    <span>{emoji}</span>
                  ) : (
                    <HelpCircle className="w-5 h-5 text-zinc-700" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Buzzed Spotlight or Status Text */}
          {status === GuessMovieStatus.Buzzed && activeTeam && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 text-center animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-amber-400 animate-ping" />
                <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                  {t("buzzedIn")}
                </span>
              </div>
              <h3 className="text-lg font-extrabold text-zinc-100">{activeTeam.name}</h3>

              {/* Admin Action Buttons: Correct / Incorrect */}
              <div className="flex items-center gap-3 w-full max-w-sm mt-1">
                <Button
                  variant="primary"
                  onClick={handleCorrect}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" /> {t("correct")} (+{stagePoints})
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleIncorrect}
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer"
                >
                  <XCircle className="w-5 h-5" /> {t("incorrect")}
                </Button>
              </div>
            </div>
          )}

          {(status === GuessMovieStatus.MovieSuccess || status === GuessMovieStatus.MovieFailed) && (
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                onClick={nextMovie}
                disabled={currentMovieIndex >= movies.length - 1}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" /> {t("nextMovie")}
              </Button>
              <Button
                variant="secondary"
                onClick={resetMovie}
                className="py-2.5 px-4 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> {t("restartRound")}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Scoreboard & Lockout Status Grid */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {t("scoreboard")}
          </span>

          <button
            onClick={resetGame}
            className="text-[10px] text-zinc-500 hover:text-zinc-300 font-mono underline transition-colors cursor-pointer"
          >
            {t("resetGame")}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {Object.values(teams).map((team) => (
            <div
              key={team.id}
              className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                team.isLockedOut
                  ? "bg-red-950/20 border-red-500/30 text-red-300 opacity-60"
                  : activeTeamId === team.id
                  ? "bg-amber-500/10 border-amber-500/50 text-amber-200"
                  : "bg-zinc-950/60 border-zinc-800/80 text-zinc-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {team.isLockedOut ? (
                  <Lock className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                )}
                <span className="text-xs font-semibold">{team.name}</span>
                <span className="text-[10px] font-mono text-zinc-500">[{team.buttonKey}]</span>
              </div>

              <div className="flex items-center gap-2">
                {team.isLockedOut && (
                  <span className="text-[9px] uppercase font-bold text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-full border border-red-500/20">
                    {t("lockedOut")}
                  </span>
                )}
                <span className="text-sm font-mono font-bold text-rose-400">
                  {team.score} {t("points")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Movie Manager Modal */}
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
        t={t}
      />
    </div>
  );
}

export { GuessMovieAdminControls as AdminControls };
