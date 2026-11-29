import * as React from "react";
import { cn } from "@/lib/utils";

export type SwitchVariant =
  | "sky"
  | "violet"
  | "amber"
  | "emerald"
  | "rose"
  | "cyan"
  | "orange"
  | "pink"
  | "green"
  | "yellow"
  | "red"
  | "indigo";

const CHECKED_VARIANT_CLASSES: Record<SwitchVariant, string> = {
  sky: "bg-sky-500",
  violet: "bg-violet-600 dark:bg-violet-500",
  amber: "bg-amber-500",
  emerald: "bg-emerald-600 dark:bg-emerald-500",
  rose: "bg-rose-600 dark:bg-rose-500",
  cyan: "bg-cyan-600 dark:bg-cyan-500",
  orange: "bg-orange-500",
  pink: "bg-pink-600 dark:bg-pink-500",
  green: "bg-green-600 dark:bg-green-500",
  yellow: "bg-yellow-500",
  red: "bg-red-600 dark:bg-red-500",
  indigo: "bg-indigo-600 dark:bg-indigo-500",
};

export interface SwitchProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
  variant?: SwitchVariant;
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, checked = false, onCheckedChange, disabled, onClick, label, id, variant = "sky", ...props }, ref) => {
    const generatedId = React.useId();
    const switchId = id ?? generatedId;

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      onCheckedChange?.(!checked);
      onClick?.(e);
    };

    const button = (
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        ref={ref}
        disabled={disabled}
        onClick={handleClick}
        className={cn(
          "peer inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          !label && className
        )}
        {...props}
      >
        <span
          className={cn(
            "inline-flex h-6 w-11 items-center rounded-full border-2 border-transparent transition-colors",
            checked ? CHECKED_VARIANT_CLASSES[variant] : "bg-zinc-300 dark:bg-zinc-800"
          )}
        >
          <span
            className={cn(
              "pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform",
              checked ? "translate-x-5" : "translate-x-0.5"
            )}
          />
        </span>
      </button>
    );

    if (!label) {
      return button;
    }

    return (
      <label
        htmlFor={switchId}
        className={cn(
          "inline-flex min-h-11 items-center gap-2.5 cursor-pointer select-none text-xs text-foreground font-sans",
          disabled && "opacity-50 cursor-not-allowed",
          className
        )}
      >
        {button}
        <span>{label}</span>
      </label>
    );
  }
);
Switch.displayName = "Switch";
