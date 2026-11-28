import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { RoundStatus } from "@/modes/types";
import { cn } from "@/lib/utils";

const activeBannerVariants = cva(
  "flex-1 min-h-11 px-3 py-2.5 border rounded-xl text-xs font-mono flex items-center justify-center text-center animate-pulse",
  {
    variants: {
      tone: {
        green: "bg-green-500/10 dark:bg-green-950/20 border-green-500/30 text-green-700 dark:text-green-400",
        sky: "bg-sky-500/10 dark:bg-sky-950/20 border-sky-500/30 text-sky-700 dark:text-sky-400",
        orange: "bg-orange-500/10 dark:bg-orange-950/20 border-orange-500/30 text-orange-700 dark:text-orange-400",
        zinc: "bg-muted/60 dark:bg-zinc-900/60 border-border text-foreground",
      },
    },
    defaultVariants: {
      tone: "zinc",
    },
  }
);

export type RoundActionsTone = NonNullable<VariantProps<typeof activeBannerVariants>["tone"]>;

export interface RoundActionsProps {
  status: RoundStatus;
  onStart: () => void;
  onReset: () => void;
  startLabel?: string;
  resetLabel?: string;
  activeLabel?: string;
  disabled?: boolean;
  tone?: RoundActionsTone;
  extraActions?: React.ReactNode;
  className?: string;
}

/**
 * Shared Idle / Active / Finished action control trio for round-based modes.
 */
export function RoundActions({
  status,
  onStart,
  onReset,
  startLabel,
  resetLabel,
  activeLabel,
  disabled = false,
  tone = "zinc",
  extraActions,
  className,
}: RoundActionsProps) {
  const t = useT();
  const isIdle = status === RoundStatus.Idle;
  const isActive = status === RoundStatus.Active || status === RoundStatus.Waiting;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {isIdle ? (
        <Button variant="primary" onClick={onStart} disabled={disabled} className="flex-1">
          <Play className="w-4 h-4 fill-current" /> {startLabel ?? t("startRound")}
        </Button>
      ) : isActive && activeLabel ? (
        <div className={activeBannerVariants({ tone })}>{activeLabel}</div>
      ) : (
        <Button variant="secondary" onClick={onReset} className="flex-1">
          <RotateCcw className="w-4 h-4" /> {resetLabel ?? t("resetRound")}
        </Button>
      )}
      {extraActions}
    </div>
  );
}
