import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "../button/button";
import { cn } from "../../../lib/utils";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
}

export function Modal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "warning",
}: ModalProps) {
  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className={cn(
          "relative w-full max-w-md bg-zinc-900/95 border border-zinc-700/80 rounded-3xl p-6 shadow-2xl shadow-black/90 flex flex-col gap-4 text-left select-none animate-in zoom-in-95 duration-200"
        )}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-xl hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div
            className={cn(
              "w-10 h-10 rounded-2xl flex items-center justify-center border shrink-0 shadow-inner",
              variant === "danger"
                ? "bg-red-500/10 border-red-500/30 text-red-400"
                : variant === "warning"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                : "bg-sky-500/10 border-sky-500/30 text-sky-400"
            )}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-100 tracking-tight">{title}</h3>
          </div>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed font-sans">{description}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} size="md">
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            size="md"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
