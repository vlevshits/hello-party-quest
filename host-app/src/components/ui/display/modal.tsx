import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConfirmVariant } from "@/types/enums";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant | `${ConfirmVariant}`;
}

export function Modal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = ConfirmVariant.Warning,
}: ModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md border-border/80 bg-zinc-950/95 p-6 backdrop-blur-xl sm:rounded-3xl">
        <DialogHeader className="gap-3 text-left">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-10 h-10 rounded-2xl flex items-center justify-center border shrink-0 shadow-inner",
                variant === ConfirmVariant.Danger
                  ? "bg-red-500/10 border-red-500/30 text-red-400"
                  : variant === ConfirmVariant.Warning
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                    : "bg-sky-500/10 border-sky-500/30 text-sky-400"
              )}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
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
