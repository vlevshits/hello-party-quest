import { ChangeEvent, Dispatch, FormEvent, RefObject, useId } from "react";
import { Check, Sparkles, Upload } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { PictureSet } from "@/modes/types";
import type { PictureManagerFormAction, PictureManagerFormState } from "./usePictureManagerForm";

interface PictureFormProps {
  sets: PictureSet[];
  state: PictureManagerFormState;
  dispatch: Dispatch<PictureManagerFormAction>;
  defaultSetId: string;
  addImageFileInputRef: RefObject<HTMLInputElement | null>;
  onSingleImageUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onBulkImageUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: FormEvent) => void;
}

export function PictureForm({
  sets,
  state,
  dispatch,
  defaultSetId,
  addImageFileInputRef,
  onSingleImageUpload,
  onBulkImageUpload,
  onSubmit,
}: PictureFormProps) {
  const t = useT();
  const titleId = useId();
  const fileId = useId();

  return (
    <form
      onSubmit={onSubmit}
      className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
          {state.editingPicture ? t("editPicture") : t("addPicture")}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col">
          <label
            htmlFor={titleId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("pictureTitleLabel")}
          </label>
          <Input
            id={titleId}
            placeholder={t("pictureTitlePlaceholder")}
            value={state.pictureTitle}
            onChange={(e) => dispatch({ type: "SET_PICTURE_TITLE", title: e.target.value })}
            className="min-h-11"
          />
        </div>

        <Field label={t("selectCategoryForPicture")}>
          <Select
            value={state.targetSetId}
            onChange={(e) => dispatch({ type: "SET_TARGET_SET_ID", setId: e.target.value })}
            aria-label={t("selectCategoryForPicture")}
            className="bg-muted/40 border-border/80 focus:border-cyan-500/60 focus:ring-cyan-500/40"
          >
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex flex-col">
          <label
            htmlFor={fileId}
            className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans block mb-1.5"
          >
            {t("imageFileLabel")}
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={state.isOptimizing}
            onClick={() => addImageFileInputRef.current?.click()}
            className="w-full gap-1.5"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            <span>{t("uploadPictures")}</span>
          </Button>
          <Input
            id={fileId}
            type="file"
            ref={addImageFileInputRef}
            onChange={state.editingPicture ? onSingleImageUpload : onBulkImageUpload}
            multiple={!state.editingPicture}
            accept="image/*"
            className="hidden"
          />
        </div>
      </div>

      {state.uploadedPreviewUrl && (
        <div className="flex items-center gap-3 p-2 bg-muted/30 border border-border/60 rounded-xl">
          <div className="w-12 h-12 rounded-lg overflow-hidden border border-border bg-muted dark:bg-zinc-950 shrink-0">
            <img
              src={state.uploadedPreviewUrl}
              alt={state.pictureTitle || t("pictureLabel")}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <span className="text-xs font-bold text-foreground truncate">
              {state.pictureTitle || t("pictureLabel")}
            </span>
            <span className="text-[10px] text-muted-foreground font-mono">
              {sets.find((s) => s.id === state.targetSetId)?.name}
            </span>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 mt-1">
        <Button
          type="submit"
          disabled={!state.uploadedPreviewUrl}
          className="gap-1.5 bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-700 dark:hover:bg-cyan-600 dark:text-white"
        >
          <Check className="w-4 h-4" />
          {t("saveChanges")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => dispatch({ type: "RESET_PICTURE_FORM", defaultSetId })}
          className="gap-1.5"
        >
          {t("cancelEdit")}
        </Button>
      </div>
    </form>
  );
}
