import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
}

interface ToastViewportProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  dismissLabel: string;
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: "border-emerald-500/40 bg-popover/95 text-emerald-800 dark:bg-zinc-900/95 dark:text-emerald-100",
  error: "border-red-500/40 bg-popover/95 text-red-800 dark:bg-zinc-900/95 dark:text-red-100",
  info: "border-sky-500/40 bg-popover/95 text-foreground dark:bg-zinc-900/95 dark:text-zinc-100",
};

const VARIANT_ICONS = {
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />,
  error: <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />,
  info: <Info className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />,
};

export function ToastViewport({ toasts, onDismiss, dismissLabel }: ToastViewportProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[100] flex max-w-sm flex-col gap-2"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role={item.variant === "error" ? "alert" : undefined}
          aria-live={item.variant === "error" ? "assertive" : undefined}
          className={cn(
            "pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200",
            VARIANT_STYLES[item.variant]
          )}
        >
          <span className="mt-0.5">{VARIANT_ICONS[item.variant]}</span>
          <span className="flex-1 leading-snug">{item.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label={dismissLabel}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

