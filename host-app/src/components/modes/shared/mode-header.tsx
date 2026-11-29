import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const modeHeaderIconVariants = cva(
  "w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors [&_svg]:w-4 [&_svg]:h-4",
  {
    variants: {
      tone: {
        amber: "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400",
        green: "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400",
        sky: "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-400",
        pink: "bg-pink-500/10 border-pink-500/30 text-pink-600 dark:text-pink-400",
        violet: "bg-violet-500/10 border-violet-500/30 text-violet-600 dark:text-violet-400",
        orange: "bg-orange-500/10 border-orange-500/30 text-orange-600 dark:text-orange-400",
        yellow: "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-400",
        emerald: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
        red: "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400",
        rose: "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400",
        cyan: "bg-cyan-500/10 border-cyan-500/30 text-cyan-700 dark:text-cyan-400",
        indigo: "bg-indigo-500/10 border-indigo-500/30 text-indigo-600 dark:text-indigo-400",
        zinc: "bg-secondary border-border text-muted-foreground",
      },
    },
    defaultVariants: {
      tone: "zinc",
    },
  }
);

export type ModeHeaderTone = NonNullable<VariantProps<typeof modeHeaderIconVariants>["tone"]>;

export interface ModeHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  tone?: ModeHeaderTone;
  badge?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

/**
 * Shared header row for mode admin control panels.
 */
export function ModeHeader({
  icon,
  title,
  subtitle,
  tone = "zinc",
  badge,
  rightSlot,
  className,
}: ModeHeaderProps) {
  return (
    <div className={cn("min-h-11 flex items-center justify-between gap-3 flex-wrap", className)}>
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex items-center gap-2.5">
          <div className={modeHeaderIconVariants({ tone })}>{icon}</div>
          <h4 className="text-sm font-bold text-foreground truncate">{title}</h4>
          {badge}
        </div>
        {subtitle && (
          <p className="text-xs text-muted-foreground font-sans leading-relaxed">{subtitle}</p>
        )}
      </div>

      {rightSlot && (
        <div className="flex items-center gap-2 min-w-0 max-w-full flex-wrap">
          {rightSlot}
        </div>
      )}
    </div>
  );
}
