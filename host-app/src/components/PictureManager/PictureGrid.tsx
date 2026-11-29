import { useState } from "react";
import { Edit3, Image as ImageIcon, Trash2 } from "lucide-react";
import { Button, ConfirmDialog } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { ConfirmVariant } from "@/types/enums";
import type { PictureItem } from "@/modes/types";

export interface PictureWithSet extends PictureItem {
  setName: string;
  parentSetId: string;
}

interface PictureGridProps {
  pictures: PictureWithSet[];
  onEdit: (setId: string, picture: PictureItem) => void;
  onRemove: (setId: string, pictureId: string) => void;
}

export function PictureGrid({ pictures, onEdit, onRemove }: PictureGridProps) {
  const t = useT();
  const [pendingDeletePic, setPendingDeletePic] = useState<PictureWithSet | null>(null);

  return (
    <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto pr-1 space-y-2 custom-scrollbar">
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
        {pictures.map((pic) => (
          <div
            key={pic.id}
            className="group relative bg-card/40 border border-border/60 hover:border-cyan-500/50 rounded-2xl p-2 flex flex-col gap-2 transition-all backdrop-blur-sm"
          >
            <div className="relative aspect-square rounded-xl overflow-hidden bg-muted dark:bg-zinc-950 border border-border/60">
              <img
                src={pic.imageUrl}
                alt={pic.title || t("pictureLabel")}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute top-1.5 right-1.5 flex items-center gap-1.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 transition-opacity">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  onClick={() => onEdit(pic.parentSetId, pic)}
                  className="rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-zinc-700/80 shadow-md"
                  aria-label={t("editPicture")}
                  title={t("editPicture")}
                >
                  <Edit3 className="w-4 h-4 text-cyan-400" />
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  onClick={() => setPendingDeletePic(pic)}
                  className="rounded-xl bg-zinc-950/85 hover:bg-red-950 border border-red-500/40 shadow-md"
                  aria-label={t("deletePicture")}
                  title={t("deletePicture")}
                >
                  <Trash2 className="w-4 h-4 text-red-400" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col px-0.5">
              <span className="text-xs font-bold text-foreground truncate">
                {pic.title || t("pictureLabel")}
              </span>
              <span className="text-[10px] text-cyan-700 dark:text-cyan-400/80 font-mono truncate">
                {pic.setName}
              </span>
            </div>
          </div>
        ))}
      </div>

      {pictures.length === 0 && (
        <div className="py-12 flex flex-col items-center justify-center text-center text-muted-foreground text-xs font-mono gap-2">
          <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
          <span>{t("emptySetUploadPrompt")}</span>
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingDeletePic !== null}
        onClose={() => setPendingDeletePic(null)}
        onConfirm={() => {
          if (pendingDeletePic) {
            onRemove(pendingDeletePic.parentSetId, pendingDeletePic.id);
            setPendingDeletePic(null);
          }
        }}
        title={t("deletePicture")}
        description={
          pendingDeletePic?.title
            ? `${pendingDeletePic.title}: ${t("deletePictureConfirm")}`
            : t("deletePictureConfirm")
        }
        confirmLabel={t("deletePicture")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </div>
  );
}
