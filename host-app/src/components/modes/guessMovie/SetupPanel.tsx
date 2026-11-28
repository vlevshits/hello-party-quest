import { Play, Sparkles, FolderHeart } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { MovieCategory, MovieList, getBilingualText } from "@/modes/types";
import { useI18n } from "@/hooks/useI18n";

export interface GuessMovieSetupActions {
  onSelectListId: (listId: string | null) => void;
  onSelectCategory: (category: MovieCategory) => void;
  onTotalRoundsChange: (rounds: number) => void;
  onStart: () => void;
}

export interface GuessMovieSetupPanelProps {
  selectedListId: string | null;
  customLists: MovieList[];
  selectedCategory: MovieCategory;
  totalRounds: number;
  allMoviesCount: number;
  canStart: boolean;
  actions: GuessMovieSetupActions;
}

export function SetupPanel({
  selectedListId,
  customLists,
  selectedCategory,
  totalRounds,
  allMoviesCount,
  canStart,
  actions,
}: GuessMovieSetupPanelProps) {
  const { language, t } = useI18n();

  return (
    <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-3">
      <span className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5" />
        {t("sessionConfiguration")}
      </span>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium flex items-center gap-1">
            <FolderHeart className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            {t("selectList")}
          </label>
          <Select
            value={selectedListId || MovieCategory.All}
            onChange={(e) =>
              actions.onSelectListId(e.target.value === MovieCategory.All ? null : e.target.value)
            }
            aria-label={t("selectList")}
            className="focus:border-rose-500/60 focus:ring-rose-500/40"
          >
            <option value={MovieCategory.All}>{t("allMoviesList")}</option>
            {customLists.map((l) => (
              <option key={l.id} value={l.id}>
                {getBilingualText(l.name, l.name_ru, language)} ({l.movieIds.length})
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium">
            {t("categoryFilter")}
          </label>
          <Select
            value={selectedCategory}
            onChange={(e) => actions.onSelectCategory(e.target.value as MovieCategory)}
            aria-label={t("categoryFilter")}
            className="focus:border-rose-500/60 focus:ring-rose-500/40"
          >
            <option value={MovieCategory.All}>{t("catAll")}</option>
            <option value={MovieCategory.Movie}>{t("catMovies")}</option>
            <option value={MovieCategory.Series}>{t("catSeries")}</option>
            <option value={MovieCategory.Cartoon}>{t("catCartoons")}</option>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium">
            {t("totalRounds")}
          </label>
          <Select
            value={totalRounds}
            onChange={(e) => actions.onTotalRoundsChange(parseInt(e.target.value, 10))}
            aria-label={t("totalRounds")}
            className="font-mono focus:border-rose-500/60 focus:ring-rose-500/40"
          >
            <option value={5}>5 {t("rounds")}</option>
            <option value={10}>10 {t("rounds")}</option>
            <option value={15}>15 {t("rounds")}</option>
            <option value={20}>20 {t("rounds")}</option>
            <option value={allMoviesCount}>
              {t("catAll")} ({allMoviesCount})
            </option>
          </Select>
        </div>
      </div>

      <Button
        variant="primary"
        onClick={actions.onStart}
        disabled={!canStart}
        className="w-full min-h-11 py-2.5 flex items-center justify-center gap-2 cursor-pointer mt-1 font-bold text-xs"
      >
        <Play className="w-4 h-4 fill-current" /> {t("startGame")}
      </Button>
    </div>
  );
}
