import { Dispatch, FormEvent, useId } from "react";
import { Check, Sparkles } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";
import { MovieCategory } from "@/types/enums";
import type { MovieManagerFormAction, MovieManagerFormState } from "./useMovieManagerForm";

interface MovieFormProps {
  state: MovieManagerFormState;
  dispatch: Dispatch<MovieManagerFormAction>;
  onSubmit: (e: FormEvent) => void;
}

export function MovieForm({ state, dispatch, onSubmit }: MovieFormProps) {
  const { t } = useI18n();
  const titleEnId = useId();
  const titleRuId = useId();
  const categoryEnId = useId();
  const categoryRuId = useId();
  const yearId = useId();

  return (
    <form
      onSubmit={onSubmit}
      className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          {state.editingMovieId ? t("editMovie") : t("addMovie")}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col">
          <label
            htmlFor={titleEnId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("titleEn")}
          </label>
          <Input
            id={titleEnId}
            required={!state.titleRu}
            placeholder={t("titleEnPlaceholder")}
            value={state.titleEn}
            onChange={(e) =>
              dispatch({ type: "SET_MOVIE_FIELD", field: "titleEn", value: e.target.value })
            }
            className="min-h-11"
          />
        </div>

        <div className="flex flex-col">
          <label
            htmlFor={titleRuId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("titleRu")}
          </label>
          <Input
            id={titleRuId}
            required={!state.titleEn}
            placeholder={t("titleRuPlaceholder")}
            value={state.titleRu}
            onChange={(e) =>
              dispatch({ type: "SET_MOVIE_FIELD", field: "titleRu", value: e.target.value })
            }
            className="min-h-11"
          />
        </div>

        <Field label={t("mediaType")}>
          <Select
            value={state.mediaType}
            onChange={(e) =>
              dispatch({ type: "SET_MEDIA_TYPE", value: e.target.value as MovieCategory })
            }
            aria-label={t("mediaType")}
            className="bg-muted/40 border-border/80 focus:border-rose-500/60 focus:ring-rose-500/40"
          >
            <option value={MovieCategory.Movie}>{t("catMovies")}</option>
            <option value={MovieCategory.Series}>{t("catSeries")}</option>
            <option value={MovieCategory.Cartoon}>{t("catCartoons")}</option>
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col">
          <label
            htmlFor={categoryEnId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("categoryEn")}
          </label>
          <Input
            id={categoryEnId}
            placeholder={t("movieCategoryEnPlaceholder")}
            value={state.categoryEn}
            onChange={(e) =>
              dispatch({ type: "SET_MOVIE_FIELD", field: "categoryEn", value: e.target.value })
            }
            className="min-h-11"
          />
        </div>

        <div className="flex flex-col">
          <label
            htmlFor={categoryRuId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("categoryRu")}
          </label>
          <Input
            id={categoryRuId}
            placeholder={t("movieCategoryRuPlaceholder")}
            value={state.categoryRu}
            onChange={(e) =>
              dispatch({ type: "SET_MOVIE_FIELD", field: "categoryRu", value: e.target.value })
            }
            className="min-h-11"
          />
        </div>

        <div className="flex flex-col">
          <label
            htmlFor={yearId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("releaseYear")}
          </label>
          <Input
            id={yearId}
            type="number"
            placeholder={t("movieYearPlaceholder")}
            value={state.year}
            onChange={(e) => dispatch({ type: "SET_YEAR", value: parseInt(e.target.value, 10) })}
            className="font-mono min-h-11"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center mt-1">
        <Input
          required
          aria-label={t("movieEmojisPlaceholder")}
          placeholder={t("movieEmojisPlaceholder")}
          value={state.emojisInput}
          onChange={(e) =>
            dispatch({ type: "SET_MOVIE_FIELD", field: "emojisInput", value: e.target.value })
          }
          className="flex-1 min-w-[180px] font-mono text-sm min-h-11"
        />
        <Button
          type="submit"
          className="gap-1.5 bg-rose-700 hover:bg-rose-800 text-white dark:bg-rose-700 dark:hover:bg-rose-600 dark:text-white"
        >
          <Check className="w-4 h-4" />
          {t("saveChanges")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => dispatch({ type: "RESET_MOVIE_FORM" })}>
          {t("cancelEdit")}
        </Button>
      </div>
    </form>
  );
}
