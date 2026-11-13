import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../primitives/dialog";
import { Button } from "../primitives/button";
import { IconTile, IconTileTone } from "./icon-tile";
import { ConfirmVariant } from "@/types/enums";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel?: string;
  variant?: ConfirmVariant | `${ConfirmVariant}`;
}

const VARIANT_TONE_MAP: Record<ConfirmVariant, IconTileTone> = {
  [ConfirmVariant.Danger]: "red",
  [ConfirmVariant.Warning]: "amber",
  [ConfirmVariant.Primary]: "sky",
};

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  closeLabel,
  variant = ConfirmVariant.Warning,
}: ConfirmDialogProps) {
  const tone = VARIANT_TONE_MAP[variant as ConfirmVariant] ?? "amber";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        closeLabel={closeLabel}
        className="max-w-md border-border/80 bg-zinc-950/95 p-6 backdrop-blur-xl sm:rounded-3xl"
      >
        <DialogHeader className="gap-3 text-left">
          <div className="flex items-center gap-3 pr-8">
            <IconTile tone={tone} size="md">
              <AlertTriangle className="w-5 h-5" />
            </IconTile>
            <DialogTitle className="text-base font-bold text-zinc-100 tracking-tight">
              {title}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-zinc-400 leading-relaxed font-sans pt-1">
            {description}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} size="md">
            {cancelLabel}
          </Button>
          <Button
            variant={variant === ConfirmVariant.Danger ? "destructive" : "default"}
            onClick={onConfirm}
            size="md"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
