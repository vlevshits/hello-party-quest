import { Dispatch, FormEvent } from "react";
import { Plus } from "lucide-react";
import { Button, TabsContent } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";
import { ManagerTabId } from "@/types/enums";
import type { MovieItem } from "@/modes/types";
import { MovieForm } from "./MovieForm";
import { MovieRow } from "./MovieRow";
import type { MovieManagerFormAction, MovieManagerFormState } from "./useMovieManagerForm";

interface MoviesTabProps {
  movies: MovieItem[];
  state: MovieManagerFormState;
  dispatch: Dispatch<MovieManagerFormAction>;
  onSubmit: (e: FormEvent) => void;
  onRemoveMovie: (id: string) => void;
}

export function MoviesTab({
  movies,
  state,
  dispatch,
  onSubmit,
  onRemoveMovie,
}: MoviesTabProps) {
  const { t } = useI18n();

  const isFormOpen = Boolean(state.isAddMovieOpen || state.editingMovieId);

  return (
    <TabsContent value={ManagerTabId.Movies} className="flex-1 min-h-0 flex flex-col overflow-hidden m-0">
      {!isFormOpen && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => dispatch({ type: "OPEN_ADD_MOVIE" })}
          className="w-full mb-3 gap-2 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 border-border/80 shrink-0"
        >
          <Plus className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          <span>{t("addMovie")}</span>
        </Button>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden">
        {isFormOpen && (
          <div className="lg:w-[440px] xl:w-[480px] shrink-0 lg:overflow-y-auto pr-1 custom-scrollbar">
            <MovieForm state={state} dispatch={dispatch} onSubmit={onSubmit} />
          </div>
        )}

        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto pr-1 space-y-2 custom-scrollbar">
          {movies.map((m, idx) => (
            <MovieRow
              key={m.id}
              movie={m}
              index={idx}
              isEditing={state.editingMovieId === m.id}
              onEdit={(movie) => dispatch({ type: "EDIT_MOVIE", movie })}
              onRemove={onRemoveMovie}
            />
          ))}
        </div>
      </div>
    </TabsContent>
  );
}
