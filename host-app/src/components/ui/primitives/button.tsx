import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 select-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98]",
        primary:
          "bg-zinc-900 text-zinc-50 hover:bg-zinc-800 border border-zinc-900/20 shadow-md shadow-zinc-900/20 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white dark:border-white/20 dark:shadow-zinc-950/40 hover:scale-[1.02] active:scale-[0.98]",
        secondary:
          "bg-secondary text-secondary-foreground border border-border/60 shadow-sm backdrop-blur-sm hover:bg-secondary/80 hover:scale-[1.02] active:scale-[0.98]",
        outline:
          "border border-border/80 bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground hover:border-border hover:scale-[1.02] active:scale-[0.98]",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground hover:scale-[1.02] active:scale-[0.98]",
        destructive:
          "bg-red-500/10 text-red-700 border border-red-500/30 hover:bg-red-500/20 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30 dark:hover:bg-red-500/25 shadow-sm hover:scale-[1.02] active:scale-[0.98]",
        danger:
          "bg-red-500/10 text-red-700 border border-red-500/30 hover:bg-red-500/20 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30 dark:hover:bg-red-500/25 shadow-sm hover:scale-[1.02] active:scale-[0.98]",
        link:
          "text-primary underline-offset-4 hover:underline",
        icon:
          "bg-secondary/80 hover:bg-secondary text-muted-foreground hover:text-foreground border border-border/60 p-1.5 rounded-xl aspect-square shrink-0 hover:scale-[1.02] active:scale-[0.98]",
      },
      size: {
        default: "min-h-11 h-11 px-4 py-2 rounded-xl",
        xs: "min-h-9 h-9 text-[11px] px-2.5 rounded-lg gap-1",
        sm: "min-h-11 h-11 text-xs px-3.5 rounded-xl gap-1.5",
        md: "min-h-11 h-11 text-xs px-4 py-2.5 rounded-xl gap-2",
        lg: "min-h-12 h-12 text-sm px-5 rounded-2xl gap-2.5",
        icon: "min-h-11 min-w-11 h-11 w-11 p-2 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
