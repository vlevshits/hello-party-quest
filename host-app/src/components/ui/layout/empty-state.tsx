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
        "flex-1 flex flex-col items-center justify-center p-8 border border-dashed border-zinc-800/80 rounded-3xl bg-zinc-900/10 min-h-[300px] my-auto text-center select-none",
        className
      )}
    >
      {icon && (
        <div className="w-12 h-12 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-400 shadow-inner">
          {icon}
        </div>
      )}
      <h3 className="text-zinc-300 font-semibold text-sm">{title}</h3>
      {description && (
        <p className="text-zinc-500 text-[11px] mt-1.5 max-w-xs leading-relaxed font-sans">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
