import { Dispatch, FormEvent, useState } from "react";
import { Check, Edit3, FolderHeart, Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, ConfirmDialog, Input, TabsContent } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";
import { ConfirmVariant, ManagerTabId } from "@/types/enums";
import { MovieItem, MovieList, getBilingualText } from "@/modes/types";
import type { MovieManagerFormAction, MovieManagerFormState } from "./useMovieManagerForm";

interface ListsTabProps {
  movies: MovieItem[];
  customLists: MovieList[];
  state: MovieManagerFormState;
  dispatch: Dispatch<MovieManagerFormAction>;
  onSubmit: (e: FormEvent) => void;
  onDeleteCustomList: (id: string) => void;
}

export function ListsTab({
  movies,
  customLists,
  state,
  dispatch,
  onSubmit,
  onDeleteCustomList,
}: ListsTabProps) {
  const { language, t } = useI18n();
  const [pendingDeleteList, setPendingDeleteList] = useState<MovieList | null>(null);

  const isFormOpen = Boolean(state.isAddListOpen || state.editingListId);

  return (
    <TabsContent value={ManagerTabId.Lists} className="flex-1 min-h-0 flex flex-col overflow-hidden m-0">
      {!isFormOpen && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => dispatch({ type: "OPEN_ADD_LIST" })}
          className="w-full mb-3 gap-2 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 border-border/80 shrink-0"
        >
          <Plus className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          <span>{t("createList")}</span>
        </Button>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden">
        {isFormOpen && (
          <form
            onSubmit={onSubmit}
            className="lg:w-[440px] xl:w-[500px] shrink-0 self-start w-full bg-card/70 border border-border/80 rounded-2xl p-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm lg:max-h-full lg:overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                <FolderHeart className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                {state.editingListId ? t("editList") : t("createList")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                required={!state.listNameRu}
                aria-label={t("listNamePlaceholder")}
                placeholder={t("listNamePlaceholder")}
                value={state.listNameEn}
                onChange={(e) =>
                  dispatch({ type: "SET_LIST_FIELD", field: "listNameEn", value: e.target.value })
                }
                className="min-h-11"
              />
              <Input
                required={!state.listNameEn}
                aria-label={t("listNameRuPlaceholder")}
                placeholder={t("listNameRuPlaceholder")}
                value={state.listNameRu}
                onChange={(e) =>
                  dispatch({ type: "SET_LIST_FIELD", field: "listNameRu", value: e.target.value })
                }
                className="min-h-11"
              />
            </div>

            <div className="flex flex-col gap-1.5 mt-1">
              <span className="text-[10px] text-muted-foreground font-sans font-semibold">
                {t("selectMoviesForList")} ({state.selectedMovieIds.length} {t("selectedCountSuffix")}):
              </span>
              <div className="max-h-44 lg:max-h-[42vh] overflow-y-auto bg-muted/50 dark:bg-zinc-950 border border-border/80 rounded-xl p-2 space-y-1.5 custom-scrollbar">
                {movies.map((m) => {
                  const isChecked = state.selectedMovieIds.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className={`min-h-11 flex items-center justify-between gap-2 px-3 py-1 rounded-xl border text-xs transition-all ${
                        isChecked
                          ? "bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-200 font-semibold"
                          : "bg-card/60 dark:bg-muted/20 border-border/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Checkbox
                        checked={isChecked}
                        onChange={() => dispatch({ type: "TOGGLE_MOVIE_IN_LIST", id: m.id })}
                        label={getBilingualText(m.title_en || m.title, m.title_ru, language)}
                        labelClassName="flex-1 min-h-11 text-xs font-semibold text-foreground"
                        className="text-rose-500 accent-rose-500"
                      />
                      <span className="text-base shrink-0">{m.emojis.slice(0, 3).join("")}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-1">
              <Button
                type="submit"
                className="gap-1.5 bg-rose-700 hover:bg-rose-800 text-white dark:bg-rose-700 dark:hover:bg-rose-600 dark:text-white"
              >
                <Check className="w-4 h-4" />
                {t("saveChanges")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => dispatch({ type: "RESET_LIST_FORM" })}
              >
                {t("cancelEdit")}
              </Button>
            </div>
          </form>
        )}

        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
        {customLists.map((list) => (
          <div
            key={list.id}
            className={`p-3.5 bg-card/40 border rounded-2xl flex items-center justify-between transition-all backdrop-blur-sm ${
              state.editingListId === list.id
                ? "border-rose-500/60 bg-rose-500/5"
                : "border-border/60 hover:border-border"
            }`}
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <FolderHeart className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span className="font-bold text-xs text-foreground">
                  {getBilingualText(list.name, list.name_ru, language)}
                </span>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                {list.movieIds.length} {t("moviesInPlaylist")}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => dispatch({ type: "EDIT_LIST", list })}
                className="rounded-xl"
                aria-label={t("editList")}
                title={t("editList")}
              >
                <Edit3 className="w-4 h-4 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPendingDeleteList(list)}
                className="rounded-xl hover:bg-red-500/10 dark:hover:bg-red-500/15"
                aria-label={t("deleteList")}
                title={t("deleteList")}
              >
                <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-700 dark:hover:text-red-400" />
              </Button>
            </div>
          </div>
        ))}
        </div>
      </div>

      <ConfirmDialog
        isOpen={pendingDeleteList !== null}
        onClose={() => setPendingDeleteList(null)}
        onConfirm={() => {
          if (pendingDeleteList) {
            onDeleteCustomList(pendingDeleteList.id);
            setPendingDeleteList(null);
          }
        }}
        title={t("deleteList")}
        description={
          pendingDeleteList
            ? `${getBilingualText(pendingDeleteList.name, pendingDeleteList.name_ru, language)}: ${t("deleteListConfirm")}`
            : t("deleteListConfirm")
        }
        confirmLabel={t("deleteList")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </TabsContent>
  );
}
