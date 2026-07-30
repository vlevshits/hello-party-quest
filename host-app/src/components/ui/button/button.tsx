import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center font-semibold tracking-wide transition-all duration-200 cursor-pointer disabled:pointer-events-none disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98] select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg shadow-sky-500/10 border border-sky-400/20",
        secondary:
          "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border border-zinc-800 shadow-sm shadow-black/20",
        outline:
          "bg-transparent hover:bg-zinc-800/60 text-zinc-300 border border-zinc-700 hover:border-zinc-600",
        ghost:
          "bg-transparent hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200 border border-transparent",
        danger:
          "bg-red-950/30 hover:bg-red-900/40 text-red-400 hover:text-red-300 border border-red-900/60 shadow-sm shadow-red-950/20",
        icon:
          "bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800/80 p-1.5 rounded-xl aspect-square shrink-0",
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
