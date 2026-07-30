import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center font-semibold tracking-wide transition-all duration-200 cursor-pointer disabled:pointer-events-none disabled:opacity-50 select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-zinc-100 text-zinc-950 hover:bg-white border border-white/20 shadow-md shadow-zinc-950/40 hover:scale-[1.02] active:scale-[0.98]",
        secondary:
          "bg-zinc-900/90 hover:bg-zinc-800/90 text-zinc-200 hover:text-white border border-zinc-700/60 shadow-sm backdrop-blur-sm hover:scale-[1.02] active:scale-[0.98]",
        outline:
          "bg-transparent hover:bg-zinc-800/60 text-zinc-300 hover:text-white border border-zinc-700/80 hover:border-zinc-600 hover:scale-[1.02] active:scale-[0.98]",
        ghost:
          "bg-transparent hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200 border border-transparent hover:scale-[1.02] active:scale-[0.98]",
        danger:
          "bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30 hover:border-red-500/50 shadow-sm hover:scale-[1.02] active:scale-[0.98]",
        icon:
          "bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800/80 p-1.5 rounded-xl aspect-square shrink-0 hover:scale-[1.02] active:scale-[0.98]",
      },
      size: {
        xs: "text-[10px] px-2 py-1 rounded-lg gap-1",
        sm: "text-xs px-2.5 py-1.5 rounded-xl gap-1.5",
        md: "text-xs px-3.5 py-2.5 rounded-xl gap-2",
        lg: "text-sm px-5 py-3 rounded-2xl gap-2.5",
        icon: "p-1.5 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
