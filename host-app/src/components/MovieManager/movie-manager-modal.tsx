import { Download, Film, FolderHeart, Upload } from "lucide-react";
import { Badge, Button, Input, ModalShell } from "@/components/ui";
import { ManagerTabId } from "@/types/enums";
import { MovieItem, MovieList } from "@/modes/types";
import { useI18n } from "@/hooks/useI18n";
import { ListsTab } from "./ListsTab";
import { MoviesTab } from "./MoviesTab";
import { useMovieManagerForm } from "./useMovieManagerForm";

export { getBilingualText } from "@/modes/types";

interface MovieManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  movies: MovieItem[];
  customLists: MovieList[];
  onAddMovie: (movie: Omit<MovieItem, "id">) => void;
  onUpdateMovie: (movie: MovieItem) => void;
  onRemoveMovie: (id: string) => void;
  onCreateCustomList: (name: string, movieIds: string[], name_ru?: string) => void;
  onUpdateCustomList: (list: MovieList) => void;
  onDeleteCustomList: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonString: string) => boolean;
}

export function MovieManagerModal({
  isOpen,
  onClose,
  movies,
  customLists = [],
  onAddMovie,
  onUpdateMovie,
  onRemoveMovie,
  onCreateCustomList,
  onUpdateCustomList,
  onDeleteCustomList,
  onExportJson,
  onImportJson,
}: MovieManagerModalProps) {
  const { t } = useI18n();
  const {
    state,
    dispatch,
    feedback,
    fileInputRef,
    handleMovieSubmit,
    handleListSubmit,
    handleFileUpload,
  } = useMovieManagerForm({
    onAddMovie,
    onUpdateMovie,
    onCreateCustomList,
    onUpdateCustomList,
    onImportJson,
  });

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      closeLabel={t("close")}
      icon={<Film className="w-5 h-5" />}
      tone="rose"
      size="fullscreen"
      title={t("manageMovies")}
      titleBadge={
        <Badge variant="outline" className="text-[10px] border-rose-500/30 text-rose-600 dark:text-rose-400">
          {movies.length} {t("moviesTab")}
        </Badge>
      }
      description={t("moviesDescription")}
      feedback={{
        message: feedback?.text,
        tone: feedback?.isError ? "error" : "success",
      }}
      headerActions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={onExportJson}
            className="gap-1.5 text-xs text-foreground"
          >
            <Download className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>{t("exportMovies")}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="gap-1.5 text-xs text-foreground"
          >
            <Upload className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>{t("importMovies")}</span>
          </Button>
          <Input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".json"
            className="hidden"
          />
        </>
      }
      tabs={{
        value: state.activeTab,
        onValueChange: (val) => dispatch({ type: "SET_TAB", tab: val }),
        gridColsClassName: "grid-cols-2 self-start mb-3",
        items: [
          {
            value: ManagerTabId.Movies,
            label: (
              <>
                <span>{t("moviesTab")}</span>
                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                  {movies.length}
                </Badge>
              </>
            ),
            icon: <Film className="w-3.5 h-3.5" />,
          },
          {
            value: ManagerTabId.Lists,
            label: (
              <>
                <span>{t("listsTab")}</span>
                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                  {customLists.length}
                </Badge>
              </>
            ),
            icon: <FolderHeart className="w-3.5 h-3.5" />,
          },
        ],
      }}
    >
      <MoviesTab
        movies={movies}
        state={state}
        dispatch={dispatch}
        onSubmit={handleMovieSubmit}
        onRemoveMovie={onRemoveMovie}
      />
      <ListsTab
        movies={movies}
        customLists={customLists}
        state={state}
        dispatch={dispatch}
        onSubmit={handleListSubmit}
        onDeleteCustomList={onDeleteCustomList}
      />

      <div className="pt-3 mt-2 border-t border-border/60 flex justify-end shrink-0">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </ModalShell>
  );
}
