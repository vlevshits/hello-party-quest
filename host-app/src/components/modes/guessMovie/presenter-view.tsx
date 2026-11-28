import { memo } from "react";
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
  ButtonBox,
  getBilingualText,
} from "../../../modes/types";
import { useI18n } from "../../../hooks/useI18n";
import { LanguageCode } from "../../../types/enums";
import { ProjectorCardGrid } from "../../ProjectorView/projector-card-grid";

interface GuessMoviePresenterViewProps {
  guessMovieState?: GameStateSync["guessMovie"];
  boxes?: ButtonBox[];
}

export const GuessMoviePresenterView = memo(function GuessMoviePresenterView({
  guessMovieState,
  boxes: _boxes = [],
}: GuessMoviePresenterViewProps) {
  const { language, t } = useI18n();
  if (!guessMovieState) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-muted-foreground font-mono">
        <Film className="w-12 h-12 mb-3 animate-pulse text-muted-foreground" />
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
        <div className="w-20 h-20 rounded-3xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-2xl shadow-rose-500/15 dark:shadow-rose-950/50">
          <Film className="w-10 h-10 animate-pulse" />
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-900 via-rose-700 to-zinc-700 dark:from-zinc-100 dark:via-rose-100 dark:to-zinc-300 tracking-tight">
            {t("modeGuessMovie")}
          </h1>
          <p className="text-sm md:text-base text-muted-foreground font-sans max-w-lg leading-relaxed">
            {t("modeGuessMovieDesc")}
          </p>
        </div>

        <div className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-card/80 dark:bg-zinc-900/60 border border-border text-xs font-bold text-muted-foreground font-mono tracking-widest uppercase shadow-lg">
          <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400 animate-spin" />
          <span>{t("statusWaiting")}</span>
        </div>
      </div>
    );
  }

  // Movie Reveal / Summary Screen Mode
  if (status === GuessMovieStatus.MovieSuccess || status === GuessMovieStatus.MovieFailed) {
    const isSuccess = status === GuessMovieStatus.MovieSuccess;
    const rawTitle = getBilingualText(currentMovie?.title_en || currentMovie?.title, currentMovie?.title_ru, language);
    const movieTitle = rawTitle.replace(/\s*\(\d{4}\)\s*$/, "").trim();
    const titleLen = movieTitle.length;

    const titleFontSize =
      titleLen > 55
        ? "text-xl md:text-2xl lg:text-3xl"
        : titleLen > 35
          ? "text-2xl md:text-3xl lg:text-4xl"
          : titleLen > 20
            ? "text-3xl md:text-4xl lg:text-5xl"
            : "text-4xl md:text-5xl lg:text-6xl";

    const movieCategory = language === LanguageCode.Ru
      ? (currentMovie?.category_ru || currentMovie?.category)
      : (currentMovie?.category || currentMovie?.category_ru);

    const movieDescription = language === LanguageCode.Ru
      ? (currentMovie?.description_ru || currentMovie?.description_en)
      : (currentMovie?.description_en || currentMovie?.description_ru);

    return (
      <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-6 py-4 animate-in zoom-in-95 duration-300">

        {/* Result Header Banner */}
        <div className="flex flex-col items-center text-center gap-2">
          <div
            className={`flex items-center gap-2 px-6 py-2 rounded-full border text-sm font-extrabold uppercase tracking-widest shadow-xl ${isSuccess
                ? "bg-emerald-500/15 dark:bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 shadow-emerald-500/10 dark:shadow-emerald-950/40"
                : "bg-red-500/15 dark:bg-red-500/20 border-red-500/50 text-red-700 dark:text-red-300 shadow-red-500/10 dark:shadow-red-950/40"
              }`}
          >
            {isSuccess ? (
              <>
                <CheckCircle className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <span>{t("movieSuccess")}</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                <span>{t("movieFailed")}</span>
              </>
            )}
          </div>

          <span className="text-xs text-muted-foreground font-mono mt-1">
            {t("movieLabel")} {currentMovieIndex + 1} / {movies.length} • {formatTime(elapsedTimeMs)}
          </span>
        </div>

        {/* Movie Title & Info Card */}
        <div className="w-full bg-card/85 dark:bg-zinc-900/40 border border-border/80 backdrop-blur-xl rounded-3xl p-6 md:p-8 flex flex-col items-center text-center gap-5 shadow-2xl shadow-rose-500/10 dark:shadow-rose-950/20 max-w-4xl mx-auto">
          <div className="flex flex-col items-center max-w-2xl w-full">
            {movieCategory && (
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-widest font-sans mb-1.5 flex items-center gap-1.5 shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                {movieCategory}
              </span>
            )}
            <h1 className={`font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-900 via-rose-700 to-zinc-700 dark:from-zinc-100 dark:via-rose-100 dark:to-zinc-300 tracking-tight leading-tight max-w-3xl ${titleFontSize}`}>
              {movieTitle}
            </h1>
            <span className="text-sm md:text-base font-mono text-muted-foreground font-bold mt-1.5 shrink-0">
              ({currentMovie?.year})
            </span>
            {movieDescription && (
              <p className="text-xs md:text-sm text-foreground/80 font-sans mt-2 max-w-xl italic leading-relaxed line-clamp-3">
                {movieDescription}
              </p>
            )}
          </div>

          {/* All Emojis Display */}
          <div className="flex items-center justify-center gap-4 flex-wrap py-2">
            {currentMovie?.emojis.map((emoji, idx) => (
              <div
                key={idx}
                className="w-16 h-20 md:w-20 md:h-24 rounded-2xl bg-card dark:bg-zinc-950 border border-rose-500/40 flex items-center justify-center text-4xl md:text-5xl shadow-xl shadow-rose-500/10 dark:shadow-rose-950/30 scale-100 animate-in zoom-in-50"
                style={{ animationDelay: `${idx * 100}ms` }}
              >
                {emoji}
              </div>
            ))}
          </div>
        </div>

        {/* Updated Team Scoreboard */}
        <div className="w-full bg-card/80 dark:bg-zinc-900/30 border border-border/80 backdrop-blur-md rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4 border-b border-border/80 pb-3">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-sans flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {t("scoreboard")}
            </span>
          </div>

          <ProjectorCardGrid defaultAutoMax={4} gap="md" className="w-full">
            {Object.values(teams).map((team) => (
              <div
                key={team.id}
                className="w-full h-full p-4 rounded-2xl bg-muted/50 dark:bg-zinc-950/80 border border-border flex flex-col items-center text-center gap-1 shadow-lg"
              >
                <span className="text-xs font-bold text-foreground">{team.name}</span>
                <span className="text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
                  {team.score}
                </span>
                <span className="text-xs text-muted-foreground font-sans">{t("points")}</span>
              </div>
            ))}
          </ProjectorCardGrid>
        </div>

      </div>
    );
  }

  // Active Guessing / Buzzed Stage View
  return (
    <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-8 py-4">

      {/* Top Bar Info */}
      <div className="w-full flex items-center justify-between bg-card/80 dark:bg-zinc-900/30 border border-border/80 backdrop-blur-md rounded-2xl px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-sans">
            {t("movieLabel")} {currentMovieIndex + 1} / {movies.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-extrabold font-mono">
            {t("stageLabel")} {currentStage} (+{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-foreground">
          <Clock className="w-4 h-4 text-rose-600 dark:text-rose-400 animate-pulse" />
          <span>{formatTime(elapsedTimeMs)}</span>
        </div>
      </div>

      {/* Main Emojis Stage Reveal Display */}
      <div className="w-full bg-card/85 dark:bg-zinc-900/40 border border-border/80 backdrop-blur-xl rounded-3xl p-10 flex flex-col items-center justify-center gap-8 shadow-2xl shadow-rose-500/10 dark:shadow-rose-950/20 min-h-[320px]">

        <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest font-sans flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          {t("emojisDisplayed")} ({revealCount} / {currentMovie?.emojis.length || 5})
        </span>

        <div className="flex items-center justify-center gap-4 md:gap-6 flex-wrap">
          {currentMovie?.emojis.map((emoji, idx) => {
            const isRevealed = idx < revealCount;
            return (
              <div
                key={idx}
                className={`w-20 h-24 md:w-24 md:h-32 rounded-3xl border flex items-center justify-center text-4xl md:text-6xl shadow-2xl transition-all duration-500 ${isRevealed
                    ? "bg-card dark:bg-zinc-950 border-rose-500/60 shadow-rose-500/15 dark:shadow-rose-950/40 scale-100 animate-in zoom-in-50"
                    : "bg-muted/50 dark:bg-zinc-950/40 border-border/80 opacity-35 scale-90"
                  }`}
              >
                {isRevealed ? (
                  <span>{emoji}</span>
                ) : (
                  <HelpCircle className="w-8 h-8 text-muted-foreground" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Buzzed Spotlight State */}
      {status === GuessMovieStatus.Buzzed && activeTeam ? (
        <div className="w-full bg-amber-500/10 border-2 border-amber-500/60 rounded-3xl p-6 flex flex-col items-center justify-center gap-2 text-center shadow-2xl shadow-amber-500/15 dark:shadow-amber-950/50 animate-in zoom-in-95 duration-200">
          <span className="text-xs font-black uppercase tracking-widest text-amber-700 dark:text-amber-400 relative inline-flex items-center justify-center">
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-ping" />
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            <span>{t("buzzedIn")}</span>
          </span>
          <h2 className="text-3xl md:text-4xl font-black text-foreground">
            {activeTeam.name}
          </h2>
        </div>
      ) : (
        /* Team Lockout Status Badges */
        <ProjectorCardGrid defaultAutoMax={4} gap="sm" className="w-full">
          {Object.values(teams).map((team) => (
            <div
              key={team.id}
              className={`w-full h-full p-3 rounded-2xl border flex items-center justify-between ${team.isLockedOut
                  ? "bg-red-500/10 dark:bg-red-950/20 border-red-500/30 text-red-700 dark:text-red-400 opacity-60"
                  : "bg-card/80 dark:bg-zinc-900/30 border-border/80 text-foreground"
                }`}
            >
              <div className="flex items-center gap-2">
                {team.isLockedOut ? (
                  <Lock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                )}
                <span className="text-xs font-semibold">{team.name}</span>
              </div>
              <span className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400">{team.score} {t("points")}</span>
            </div>
          ))}
        </ProjectorCardGrid>
      )}

    </div>
  );
});

export { GuessMoviePresenterView as PresenterView };
