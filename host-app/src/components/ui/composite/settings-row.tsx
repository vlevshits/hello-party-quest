import * as React from "react";
import { cn } from "@/lib/utils";

export interface SettingsRowProps {
  title: string;
  description?: string;
  control?: React.ReactNode;
  children?: React.ReactNode;
  orientation?: "horizontal" | "vertical";
  className?: string;
}

export function SettingsRow({
  title,
  description,
  control,
  children,
  orientation = "horizontal",
  className,
}: SettingsRowProps) {
  if (orientation === "vertical") {
    return (
      <div className={cn("p-4 flex flex-col gap-3", className)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-foreground">{title}</h4>
            {description && (
              <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
            )}
          </div>
          {control}
        </div>
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "p-4 flex flex-wrap items-center justify-between gap-4",
        className
      )}
    >
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      {control ?? children}
    </div>
  );
}
