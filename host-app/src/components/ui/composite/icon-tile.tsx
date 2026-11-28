import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const iconTileVariants = cva(
  "flex items-center justify-center border shrink-0 shadow-inner transition-colors",
  {
    variants: {
      tone: {
        sky: "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-400",
        amber: "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400",
        rose: "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400",
        red: "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400",
        emerald: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
        indigo: "bg-indigo-500/10 border-indigo-500/30 text-indigo-600 dark:text-indigo-400",
        violet: "bg-violet-500/10 border-violet-500/30 text-violet-600 dark:text-violet-400",
        cyan: "bg-cyan-500/10 border-cyan-500/30 text-cyan-700 dark:text-cyan-400",
        zinc: "bg-secondary border-border text-muted-foreground",
      },
      size: {
        sm: "w-7 h-7 rounded-xl",
        md: "w-10 h-10 rounded-2xl",
        lg: "w-12 h-12 rounded-2xl",
      },
    },
    defaultVariants: {
      tone: "sky",
      size: "md",
    },
  }
);

export type IconTileTone = NonNullable<VariantProps<typeof iconTileVariants>["tone"]>;
export type IconTileSize = NonNullable<VariantProps<typeof iconTileVariants>["size"]>;

export interface IconTileProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof iconTileVariants> {}

export const IconTile = React.forwardRef<HTMLDivElement, IconTileProps>(
  ({ className, tone, size, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(iconTileVariants({ tone, size }), className)}
      {...props}
    >
      {children}
    </div>
  )
);
IconTile.displayName = "IconTile";

export { iconTileVariants };
