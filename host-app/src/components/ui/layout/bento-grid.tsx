import * as React from "react";
import { cn } from "../../../lib/utils";

export interface BentoGridProps extends React.HTMLAttributes<HTMLDivElement> {
  cols?: number;
}

export function BentoGrid({ className, children, ...props }: BentoGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-3",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface BentoItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  as?: "button" | "div";
}

export function BentoItem({
  as,
  className,
  children,
  onClick,
  ...props
}: BentoItemProps) {
  const baseClassName = cn(
    "flex flex-col items-start justify-between text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer hover:scale-[1.01] active:scale-[0.99] min-w-0 h-full select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className
  );

  if (as === "div" || (!onClick && as !== "button")) {
    return (
      <div className={baseClassName} {...(props as React.HTMLAttributes<HTMLDivElement>)}>
        {children}
      </div>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClassName} {...props}>
      {children}
    </button>
  );
}

BentoGrid.Item = BentoItem;
