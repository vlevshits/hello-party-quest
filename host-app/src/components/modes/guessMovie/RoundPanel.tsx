import { Play, RotateCcw, HelpCircle, Eye } from "lucide-react";
import { Button } from "@/components/ui";
import { GuessMovieStatus, MovieItem, getBilingualText } from "@/modes/types";
import { useI18n } from "@/hooks/useI18n";

export interface GuessMovieRoundActions {
  onNextStage: () => void;
  onNextMovie: () => void;
  onResetMovie: () => void;
}

export interface GuessMovieRoundPanelProps {
  currentStage: number;
  stagePoints: number;
  revealCount: number;
  currentMovie: MovieItem | null | undefined;
  currentMovieIndex: number;
  totalMovies: number;
  status: GuessMovieStatus;
  actions: GuessMovieRoundActions;
}

export function RoundPanel({
  currentStage,
  stagePoints,
  revealCount,
  currentMovie,
  currentMovieIndex,
  totalMovies,
  status,
  actions,
}: GuessMovieRoundPanelProps) {
  const { language, t } = useI18n();

  return (
    <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider font-sans text-muted-foreground">
            {t("stageLabel")} {currentStage} / 3
          </span>
          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px] font-bold font-mono">
            +{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")}
          </span>
        </div>

        <span className="text-[10px] text-muted-foreground font-mono">
          {t("emojisDisplayed")}: {revealCount} / {currentMovie?.emojis.length || 5}
        </span>
      </div>

      {currentMovie && (
        <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-muted/50 dark:bg-zinc-950/80 border border-rose-500/30 text-center gap-0.5 shadow-inner">
          <span className="text-[10px] font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            {t("secretAnswerLabel")}
          </span>
          <h3 className="text-base md:text-lg font-black text-foreground tracking-tight">
            {getBilingualText(
              currentMovie?.title_en || currentMovie?.title,
              currentMovie?.title_ru,
              language
            )}
            <span className="text-muted-foreground font-mono text-xs font-bold ml-2">
              ({currentMovie.year})
            </span>
          </h3>
        </div>
      )}

      <div className="flex items-center justify-center gap-3 py-2 flex-wrap">
        {currentMovie?.emojis.map((emoji, idx) => {
          const isRevealed = idx < revealCount;
          return (
            <div
              key={`${currentMovie.id}-emoji-${idx}`}
              className={`w-14 h-16 rounded-2xl border flex items-center justify-center text-3xl shadow-lg transition-all duration-300 ${
                isRevealed
                  ? "bg-card dark:bg-zinc-900 border-rose-500/50 shadow-rose-500/10 dark:shadow-rose-950/20 scale-100 animate-in zoom-in-50"
                  : "bg-muted/50 dark:bg-zinc-950/60 border-border/80 opacity-40 scale-95"
              }`}
            >
              {isRevealed ? (
                <span>{emoji}</span>
              ) : (
                <HelpCircle className="w-5 h-5 text-muted-foreground" />
              )}
            </div>
          );
        })}
      </div>

      {status !== GuessMovieStatus.Buzzed && (
        <div className="flex items-center gap-3 flex-wrap">
          <Button
            variant="primary"
            onClick={actions.onNextStage}
            disabled={
              currentStage >= 3 ||
              status === GuessMovieStatus.MovieSuccess ||
              status === GuessMovieStatus.MovieFailed
            }
            className="flex-1 min-h-11 bg-rose-700 hover:bg-rose-800 disabled:opacity-40 disabled:hover:bg-rose-700 text-white dark:bg-rose-700 dark:hover:bg-rose-600 dark:text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-rose-950/40 cursor-pointer text-xs"
          >
            <Eye className="w-4 h-4" /> {t("pictureNextStageBtn")}
          </Button>

          <Button
            variant="primary"
            onClick={actions.onNextMovie}
            disabled={
              currentMovieIndex >= totalMovies - 1 ||
              (status !== GuessMovieStatus.MovieSuccess &&
                status !== GuessMovieStatus.MovieFailed &&
                currentStage < 3)
            }
            className="flex-1 min-h-11 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer text-xs"
          >
            <Play className="w-4 h-4 fill-current" /> {t("nextMovie")}
          </Button>

          <Button
            variant="secondary"
            onClick={actions.onResetMovie}
            className="min-h-11 py-2.5 px-4 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> {t("restartRound")}
          </Button>
        </div>
      )}
    </div>
  );
}
