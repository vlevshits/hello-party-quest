import { useState } from "react";
import { Edit3, Trash2 } from "lucide-react";
import { Badge, Button, ConfirmDialog } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";
import { ConfirmVariant } from "@/types/enums";
import { MovieCategory, MovieCategoryValue, MovieItem, getBilingualText } from "@/modes/types";

interface MovieRowProps {
  movie: MovieItem;
  index: number;
  isEditing: boolean;
  onEdit: (movie: MovieItem) => void;
  onRemove: (id: string) => void;
}

export function MovieRow({ movie, index, isEditing, onEdit, onRemove }: MovieRowProps) {
  const { language, t } = useI18n();
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const localizedTitle = getBilingualText(movie.title_en || movie.title, movie.title_ru, language);

  const getMediaTypeLabel = (type?: MovieCategoryValue) => {
    if (type === MovieCategory.Series) return t("catSeries");
    if (type === MovieCategory.Cartoon) return t("catCartoons");
    return t("catMovies");
  };

  return (
    <div
      className={`flex items-center justify-between p-3 bg-card/40 border rounded-2xl transition-all backdrop-blur-sm ${
        isEditing ? "border-rose-500/60 bg-rose-500/5" : "border-border/60 hover:border-border"
      }`}
    >
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono text-muted-foreground w-7">#{index + 1}</span>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-xs text-foreground">
              {getBilingualText(movie.title_en || movie.title, movie.title_ru, language)}
            </span>
            <span className="text-[10px] text-muted-foreground font-mono">({movie.year})</span>
            <Badge variant="secondary" className="text-[10px] uppercase font-bold py-0 h-4">
              {getMediaTypeLabel(movie.type)}
            </Badge>
          </div>

          <div className="flex items-center gap-2 mt-1 text-base">
            {movie.emojis.map((emoji, i) => (
              <span
                key={`${movie.id}-emoji-${i}`}
                className="inline-block hover:scale-125 transition-transform"
              >
                {emoji}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onEdit(movie)}
          className="rounded-xl"
          aria-label={t("editMovie")}
          title={t("editMovie")}
        >
          <Edit3 className="w-4 h-4 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsConfirmDeleteOpen(true)}
          className="rounded-xl hover:bg-red-500/10 dark:hover:bg-red-500/15"
          aria-label={t("deleteMovie")}
          title={t("deleteMovie")}
        >
          <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-700 dark:hover:text-red-400" />
        </Button>
      </div>

      <ConfirmDialog
        isOpen={isConfirmDeleteOpen}
        onClose={() => setIsConfirmDeleteOpen(false)}
        onConfirm={() => {
          setIsConfirmDeleteOpen(false);
          onRemove(movie.id);
        }}
        title={t("deleteMovie")}
        description={`${localizedTitle}: ${t("deleteMovieConfirm")}`}
        confirmLabel={t("deleteMovie")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </div>
  );
}
