import {
  Film,
  Trophy,
  Sparkles,
  HelpCircle,
  Clock,
  CheckCircle,
  XCircle,
  Lock
} from "lucide-react";
import {
  GuessMovieStatus,
  GameStateSync,
  ButtonBox
} from "../../../modes/types";

interface GuessMoviePresenterViewProps {
  guessMovieState?: GameStateSync["guessMovieState"];
  boxes?: ButtonBox[];
  t: (key: any) => string;
}

export function GuessMoviePresenterView({
  guessMovieState,
  boxes: _boxes = [],
  t
}: GuessMoviePresenterViewProps) {
  if (!guessMovieState) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-zinc-500 font-mono">
        <Film className="w-12 h-12 mb-3 animate-pulse text-zinc-600" />
        <span>{t("projectorWaiting")}</span>
      </div>
    );
  }

  const {
    movies,
    currentMovieIndex,
    currentStage,
    status,
    activeTeamId,
    teams,
    elapsedTimeMs
  } = guessMovieState;

  const currentMovie = movies[currentMovieIndex];

  // Number of emojis revealed for current stage (Stage 1 = 3, Stage 2 = 4, Stage 3 = 5)
  const revealCount = currentStage === 1 ? 3 : currentStage === 2 ? 4 : 5;
  const stagePoints = currentStage === 1 ? 3 : currentStage === 2 ? 2 : 1;

  const activeTeam = activeTeamId ? teams[activeTeamId] : null;

  // Format stopwatch elapsed time
  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  // Standby / Idle Waiting Screen (Before Session Starts)
  if (status === GuessMovieStatus.Idle) {
    return (
      <div className="w-full max-w-4xl flex flex-col items-center justify-center text-center gap-6 py-16 animate-in fade-in duration-300">
        <div className="w-20 h-20 rounded-3xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shadow-2xl shadow-rose-950/50">
          <Film className="w-10 h-10 animate-pulse" />
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-100 via-rose-100 to-zinc-300 tracking-tight">
            {t("modeGuessMovie")}
          </h1>
          <p className="text-sm md:text-base text-zinc-400 font-sans max-w-lg leading-relaxed">
            {t("modeGuessMovieDesc")}
          </p>
        </div>

        <div className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-zinc-900/60 border border-zinc-800 text-xs font-bold text-zinc-400 font-mono tracking-widest uppercase shadow-lg">
          <Sparkles className="w-4 h-4 text-rose-400 animate-spin" />
          <span>{t("statusWaiting")}</span>
        </div>
      </div>
    );
  }

  // Movie Reveal / Summary Screen Mode
  if (status === GuessMovieStatus.MovieSuccess || status === GuessMovieStatus.MovieFailed) {
    const isSuccess = status === GuessMovieStatus.MovieSuccess;
    return (
      <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-8 py-6 animate-in zoom-in-95 duration-300">
        
        {/* Result Header Banner */}
        <div className="flex flex-col items-center text-center gap-2">
          <div
            className={`flex items-center gap-2 px-6 py-2 rounded-full border text-sm font-extrabold uppercase tracking-widest shadow-xl ${
              isSuccess
                ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-emerald-950/40"
                : "bg-red-500/20 border-red-500/50 text-red-300 shadow-red-950/40"
            }`}
          >
            {isSuccess ? (
              <>
                <CheckCircle className="w-5 h-5 text-emerald-400" />
                <span>{t("movieSuccess")}</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-red-400" />
                <span>{t("movieFailed")}</span>
              </>
            )}
          </div>

          <span className="text-xs text-zinc-400 font-mono mt-1">
            {t("movieLabel")} {currentMovieIndex + 1} / {movies.length} • {formatTime(elapsedTimeMs)}
          </span>
        </div>

        {/* Movie Title & Info Card */}
        <div className="w-full bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-xl rounded-3xl p-8 flex flex-col items-center text-center gap-6 shadow-2xl shadow-rose-950/20">
          <div className="flex flex-col items-center max-w-2xl">
            <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest font-sans mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {currentMovie?.category_ru || currentMovie?.category}
            </span>
            <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-100 via-rose-100 to-zinc-300 tracking-tight">
              {currentMovie?.title_en || currentMovie?.title}
            </h1>
            {currentMovie?.title_ru && currentMovie?.title_ru !== (currentMovie?.title_en || currentMovie?.title) && (
              <h2 className="text-xl font-bold text-rose-300/90 mt-0.5">
                {currentMovie.title_ru}
              </h2>
            )}
            <span className="text-base font-mono text-zinc-400 font-bold mt-1">
              ({currentMovie?.year})
            </span>
            {(currentMovie?.description_ru || currentMovie?.description_en) && (
              <p className="text-xs text-zinc-300/80 font-sans mt-3 max-w-xl italic leading-relaxed">
                {currentMovie.description_ru || currentMovie.description_en}
              </p>
            )}
          </div>

          {/* All Emojis Display */}
          <div className="flex items-center justify-center gap-4 flex-wrap py-2">
            {currentMovie?.emojis.map((emoji, idx) => (
              <div
                key={idx}
                className="w-16 h-20 md:w-20 md:h-24 rounded-2xl bg-zinc-950 border border-rose-500/40 flex items-center justify-center text-4xl md:text-5xl shadow-xl shadow-rose-950/30 scale-100 animate-in zoom-in-50"
                style={{ animationDelay: `${idx * 100}ms` }}
              >
                {emoji}
              </div>
            ))}
          </div>
        </div>

        {/* Updated Team Scoreboard */}
        <div className="w-full bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4 border-b border-zinc-800/80 pb-3">
            <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider font-sans flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              {t("scoreboard")}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.values(teams).map((team) => (
              <div
                key={team.id}
                className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 flex flex-col items-center text-center gap-1 shadow-lg"
              >
                <span className="text-xs font-bold text-zinc-300">{team.name}</span>
                <span className="text-2xl font-black font-mono text-rose-400">
                  {team.score}
                </span>
                <span className="text-[10px] text-zinc-500 font-sans">{t("points")}</span>
              </div>
            ))}
          </div>
        </div>

      </div>
    );
  }

  // Active Guessing / Buzzed Stage View
  return (
    <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-8 py-4">
      
      {/* Top Bar Info */}
      <div className="w-full flex items-center justify-between bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-2xl px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider font-sans">
            {t("movieLabel")} {currentMovieIndex + 1} / {movies.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-extrabold font-mono">
            {t("stageLabel")} {currentStage} (+{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
          <Clock className="w-4 h-4 text-rose-400 animate-pulse" />
          <span>{formatTime(elapsedTimeMs)}</span>
        </div>
      </div>

      {/* Main Emojis Stage Reveal Display */}
      <div className="w-full bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-xl rounded-3xl p-10 flex flex-col items-center justify-center gap-8 shadow-2xl shadow-rose-950/20 min-h-[320px]">
        
        <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-sans flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-400" />
          {t("emojisDisplayed")} ({revealCount} / {currentMovie?.emojis.length || 5})
        </span>

        <div className="flex items-center justify-center gap-4 md:gap-6 flex-wrap">
          {currentMovie?.emojis.map((emoji, idx) => {
            const isRevealed = idx < revealCount;
            return (
              <div
                key={idx}
                className={`w-20 h-24 md:w-24 md:h-32 rounded-3xl border flex items-center justify-center text-4xl md:text-6xl shadow-2xl transition-all duration-500 ${
                  isRevealed
                    ? "bg-zinc-950 border-rose-500/60 shadow-rose-950/40 scale-100 animate-in zoom-in-50"
                    : "bg-zinc-950/40 border-zinc-800/80 opacity-25 scale-90"
                }`}
              >
                {isRevealed ? (
                  <span>{emoji}</span>
                ) : (
                  <HelpCircle className="w-8 h-8 text-zinc-700" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Buzzed Spotlight State */}
      {status === GuessMovieStatus.Buzzed && activeTeam ? (
        <div className="w-full bg-amber-500/10 border-2 border-amber-500/60 rounded-3xl p-6 flex flex-col items-center justify-center gap-2 text-center shadow-2xl shadow-amber-950/50 animate-in zoom-in-95 duration-200">
          <span className="text-xs font-black uppercase tracking-widest text-amber-400 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-amber-400 animate-ping" />
            {t("buzzedIn")}
          </span>
          <h2 className="text-3xl md:text-4xl font-black text-zinc-100">
            {activeTeam.name}
          </h2>
        </div>
      ) : (
        /* Team Lockout Status Badges */
        <div className="w-full grid grid-cols-2 md:grid-cols-4 gap-3">
          {Object.values(teams).map((team) => (
            <div
              key={team.id}
              className={`p-3 rounded-2xl border flex items-center justify-between ${
                team.isLockedOut
                  ? "bg-red-950/20 border-red-500/30 text-red-400 opacity-50"
                  : "bg-zinc-900/30 border-zinc-800/80 text-zinc-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {team.isLockedOut ? (
                  <Lock className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <span className="text-xs font-semibold">{team.name}</span>
              </div>
              <span className="text-xs font-mono font-bold text-rose-400">{team.score} {t("points")}</span>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}

export { GuessMoviePresenterView as PresenterView };
