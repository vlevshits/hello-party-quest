import { AlertCircle, Check } from "lucide-react";
import { Badge } from "../primitives/badge";
import { cn } from "@/lib/utils";

export type FeedbackTone = "success" | "error";

export interface FeedbackBadgeProps {
  message: string | null | undefined;
  tone?: FeedbackTone;
  className?: string;
}

export function FeedbackBadge({
  message,
  tone = "success",
  className,
}: FeedbackBadgeProps) {
  if (!message) return null;

  return (
    <Badge
      variant="outline"
      role="status"
      aria-live="polite"
      className={cn(
        "text-xs animate-in fade-in",
        tone === "error"
          ? "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30"
          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        className
      )}
    >
      {tone === "error" ? (
        <AlertCircle className="w-3 h-3 mr-1 shrink-0" />
      ) : (
        <Check className="w-3 h-3 mr-1 shrink-0" />
      )}
      {message}
    </Badge>
  );
}
