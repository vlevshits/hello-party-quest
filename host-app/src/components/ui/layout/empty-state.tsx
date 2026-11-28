import React from "react";
import { cn } from "../../../lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex-1 flex flex-col items-center justify-center p-10 border border-dashed border-border/80 rounded-3xl bg-card/60 dark:bg-zinc-900/20 backdrop-blur-sm min-h-[280px] my-auto text-center select-none shadow-lg shadow-zinc-900/5 dark:shadow-xl dark:shadow-black/20",
        className
      )}
    >
      {icon && (
        <div className="w-14 h-14 rounded-2xl bg-secondary dark:bg-zinc-900/90 border border-border/80 dark:border-zinc-700/60 flex items-center justify-center mb-4 text-muted-foreground shadow-sm dark:shadow-lg dark:shadow-black/40 relative">
          <div className="absolute inset-0 bg-sky-500/5 rounded-2xl animate-pulse" />
          {icon}
        </div>
      )}
      <h3 className="text-foreground font-semibold text-sm tracking-tight">{title}</h3>
      {description && (
        <p className="text-muted-foreground text-xs mt-2 max-w-sm leading-relaxed font-sans">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
