import { useEffect, useState } from "react";
import {
  Film,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Settings,
  HelpCircle,
  Timer,
  Sparkles,
  FolderHeart,
  Eye,
  ChevronDown
} from "lucide-react";
import { useGuessMovieMode } from "../../../modes/guessMovie";
import { Button } from "../../ui/button/button";
import { Scoreboard } from "../../ui/display/scoreboard";
import {
  GuessMovieStatus,
  GameStateSync,
  ButtonBox,
  MovieCategory
} from "../../../modes/types";
import { MovieManagerModal, getBilingualText } from "../../MovieManager/movie-manager-modal";

import { TeamManagerHook } from "../../../hooks/useTeamManager";

interface GuessMovieAdminControlsProps {
  boxes?: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  teamManager?: TeamManagerHook;
}

export function GuessMovieAdminControls({
  boxes = [],
  t,
  language,
  onRoundActiveChange,
  onGameStateChange,
  teamManager,
}: GuessMovieAdminControlsProps) {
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
    importMoviesFromJson
  } = useGuessMovieMode({ boxes, teamManager });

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
    selectedCategory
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
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Stopwatch metric readout (only when active session) */}
          {status !== GuessMovieStatus.Idle && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs font-mono text-zinc-200">
              <Timer className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
              <span>{formatTime(elapsedTimeMs)}</span>
            </div>
          )}

          {/* Reset Game button (always accessible after game starts) */}
          {status !== GuessMovieStatus.Idle && (
            <Button
              variant="outline"
              size="sm"
              onClick={resetGame}
              className="gap-1.5 font-semibold text-xs text-red-400 hover:text-red-300 border-red-500/30 hover:bg-red-500/10 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("resetGame")}</span>
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsManagerOpen(true)}
            className="gap-2 font-semibold text-xs cursor-pointer"
          >
            <Settings className="w-4 h-4 text-rose-400" />
            <span>{t("manageMovies")}</span>
          </Button>
        </div>
      </div>

      {/* Session Setup Options (Before Game Starts or in Idle) */}
      {status === GuessMovieStatus.Idle && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3">
          <span className="text-xs font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {t("sessionConfiguration")}
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Playlist Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-xs text-zinc-300 font-sans font-medium flex items-center gap-1">
                <FolderHeart className="w-3.5 h-3.5 text-rose-400" />
                {t("selectList")}
              </label>
              <div className="relative w-full">
                <select
                  value={selectedListId || "all"}
                  onChange={(e) => setSelectedListId(e.target.value === "all" ? null : e.target.value)}
                  className="w-full h-9 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 cursor-pointer transition-all"
                >
                  <option value="all">{t("allMoviesList")}</option>
                  {customLists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {getBilingualText(l.name, l.name_ru, language)} ({l.movieIds.length})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Category Subset Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-xs text-zinc-300 font-sans font-medium">{t("categoryFilter")}</label>
              <div className="relative w-full">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as MovieCategory)}
                  className="w-full h-9 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 cursor-pointer transition-all"
                >
                  <option value="all">{t("catAll")}</option>
                  <option value="movie">{t("catMovies")}</option>
                  <option value="series">{t("catSeries")}</option>
                  <option value="cartoon">{t("catCartoons")}</option>
                </select>
                <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Total Rounds Selector */}
            <div className="flex flex-col gap-1">
              <label className="text-xs text-zinc-300 font-sans font-medium">{t("totalRounds")}</label>
              <div className="relative w-full">
                <select
                  value={totalRounds}
                  onChange={(e) => setTotalRounds(parseInt(e.target.value, 10))}
                  className="w-full h-9 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 font-mono cursor-pointer transition-all"
                >
                  <option value={5}>5 {t("rounds")}</option>
                  <option value={10}>10 {t("rounds")}</option>
                  <option value={15}>15 {t("rounds")}</option>
                  <option value={20}>20 {t("rounds")}</option>
                  <option value={allMovies.length}>{t("catAll")} ({allMovies.length})</option>
                </select>
                <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={startMovieSession}
            disabled={boxes.length === 0}
            className="w-full py-2.5 flex items-center justify-center gap-2 cursor-pointer mt-1 font-bold text-xs"
          >
            <Play className="w-4 h-4 fill-current" /> {t("startGame")}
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

          {/* Secret Movie Title Banner (Visible only to host in admin panel) */}
          {currentMovie && (
            <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-zinc-950/80 border border-rose-500/30 text-center gap-0.5 shadow-inner">
              <span className="text-[10px] font-bold uppercase tracking-widest text-rose-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-rose-400" />
                {t("secretAnswerLabel")}
              </span>
              <h3 className="text-base md:text-lg font-black text-zinc-100 tracking-tight">
                {getBilingualText(currentMovie?.title_en || currentMovie?.title, currentMovie?.title_ru, language)}
                <span className="text-zinc-400 font-mono text-xs font-bold ml-2">({currentMovie.year})</span>
              </h3>
            </div>
          )}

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
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider relative inline-flex items-center justify-center">
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>{t("buzzedIn")}</span>
              </span>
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

          {/* Stage Progression & Round Actions */}
          {status !== GuessMovieStatus.Buzzed && (
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                onClick={nextStage}
                disabled={currentStage >= 3 || status === GuessMovieStatus.MovieSuccess || status === GuessMovieStatus.MovieFailed}
                className="flex-1 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:hover:bg-rose-600 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-rose-950/40 cursor-pointer text-xs"
              >
                <Eye className="w-4 h-4" /> {t("pictureNextStageBtn")}
              </Button>

              <Button
                variant="primary"
                onClick={nextMovie}
                disabled={
                  currentMovieIndex >= movies.length - 1 ||
                  (status !== GuessMovieStatus.MovieSuccess && status !== GuessMovieStatus.MovieFailed && currentStage < 3)
                }
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer text-xs"
              >
                <Play className="w-4 h-4 fill-current" /> {t("nextMovie")}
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

      {/* Scoreboard Block (Only displayed after game starts and until reset) */}
      {status !== GuessMovieStatus.Idle && (
        <Scoreboard
          teams={Object.values(teams)}
          activeTeamId={activeTeamId}
          t={t}
          showReset={false}
        />
      )}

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
        language={language}
      />
    </div>
  );
}

export { GuessMovieAdminControls as AdminControls };
