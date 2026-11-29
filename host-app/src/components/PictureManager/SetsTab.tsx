import { Dispatch, FormEvent, useState } from "react";
import { Check, Edit3, FolderHeart, Plus, Trash2 } from "lucide-react";
import { Button, ConfirmDialog, Input, TabsContent } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { ConfirmVariant } from "@/types/enums";
import type { PictureSet } from "@/modes/types";
import type { PictureManagerFormAction, PictureManagerFormState } from "./usePictureManagerForm";

interface SetsTabProps {
  sets: PictureSet[];
  state: PictureManagerFormState;
  dispatch: Dispatch<PictureManagerFormAction>;
  onSubmit: (e: FormEvent) => void;
  onDeleteSet: (setId: string) => void;
}

export function SetsTab({ sets, state, dispatch, onSubmit, onDeleteSet }: SetsTabProps) {
  const t = useT();
  const [pendingDeleteSet, setPendingDeleteSet] = useState<PictureSet | null>(null);

  const isFormOpen = Boolean(state.isAddCategoryOpen || state.editingCategoryId);

  return (
    <TabsContent value="categories" className="flex-1 min-h-0 flex flex-col overflow-hidden m-0">
      {!isFormOpen && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => dispatch({ type: "OPEN_ADD_CATEGORY" })}
          className="w-full mb-3 gap-2 text-cyan-700 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 border-border/80 shrink-0"
        >
          <Plus className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
          <span>{t("addCategory")}</span>
        </Button>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden">
        {isFormOpen && (
          <form
            onSubmit={onSubmit}
            className="lg:w-[380px] xl:w-[420px] shrink-0 self-start w-full bg-card/70 border border-border/80 rounded-2xl p-4 flex flex-col gap-3 animate-in zoom-in-95 duration-150 backdrop-blur-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                <FolderHeart className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                {state.editingCategoryId ? t("editCategory") : t("addCategory")}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <Input
                required
                aria-label={t("categoryNamePlaceholder")}
                placeholder={t("categoryNamePlaceholder")}
                value={state.categoryName}
                onChange={(e) => dispatch({ type: "SET_CATEGORY_NAME", name: e.target.value })}
                className="flex-1 min-w-[180px] min-h-11"
              />
              <Button
                type="submit"
                className="gap-1.5 bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-700 dark:hover:bg-cyan-600 dark:text-white"
              >
                <Check className="w-4 h-4" />
                {t("saveChanges")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => dispatch({ type: "RESET_CATEGORY_FORM" })}
              >
                {t("cancelEdit")}
              </Button>
            </div>
          </form>
        )}

        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
        {sets.map((set) => (
          <div
            key={set.id}
            className={`p-3.5 bg-card/40 border rounded-2xl flex items-center justify-between transition-all backdrop-blur-sm ${
              state.editingCategoryId === set.id
                ? "border-cyan-500/60 bg-cyan-500/5"
                : "border-border/60 hover:border-border"
            }`}
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <FolderHeart className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
                <span className="font-bold text-xs text-foreground">{set.name}</span>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                {set.items.length} {t("picsCount")}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => dispatch({ type: "EDIT_CATEGORY", category: set })}
                className="rounded-xl"
                aria-label={t("editCategory")}
                title={t("editCategory")}
              >
                <Edit3 className="w-4 h-4 text-muted-foreground hover:text-cyan-700 dark:hover:text-cyan-400" />
              </Button>
              {sets.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setPendingDeleteSet(set)}
                  className="rounded-xl hover:bg-red-500/10 dark:hover:bg-red-500/15"
                  aria-label={t("deleteCategory")}
                  title={t("deleteCategory")}
                >
                  <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-700 dark:hover:text-red-400" />
                </Button>
              )}
            </div>
          </div>
        ))}
        </div>
      </div>

      <ConfirmDialog
        isOpen={pendingDeleteSet !== null}
        onClose={() => setPendingDeleteSet(null)}
        onConfirm={() => {
          if (pendingDeleteSet) {
            onDeleteSet(pendingDeleteSet.id);
            setPendingDeleteSet(null);
          }
        }}
        title={t("deleteCategory")}
        description={
          pendingDeleteSet
            ? `${pendingDeleteSet.name}: ${t("deleteCategoryConfirm")}`
            : t("deleteCategoryConfirm")
        }
        confirmLabel={t("deleteCategory")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </TabsContent>
  );
}
