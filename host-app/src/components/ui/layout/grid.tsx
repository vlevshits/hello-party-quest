import * as React from "react";
import { cn } from "../../../lib/utils";

export interface GridProps extends React.HTMLAttributes<HTMLDivElement> {
  cols?: 1 | 2 | 3 | 4;
}

export function Grid({ className, cols = 3, children, ...props }: GridProps) {
  const colStyles = {
    1: "grid-cols-1",
    2: "grid-cols-1 md:grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
    4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5",
  };

  return (
    <div className={cn("grid gap-6", colStyles[cols], className)} {...props}>
      {children}
    </div>
  );
}
