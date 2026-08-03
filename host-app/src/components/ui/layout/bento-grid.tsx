import * as React from "react";
import { cn } from "../../../lib/utils";

export interface BentoGridProps extends React.HTMLAttributes<HTMLDivElement> {
  cols?: number;
}

export function BentoGrid({ className, children, ...props }: BentoGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-3.5",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function BentoItem({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex flex-col items-start text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-w-0",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

BentoGrid.Item = BentoItem;
