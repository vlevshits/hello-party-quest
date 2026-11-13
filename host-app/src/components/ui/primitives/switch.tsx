import * as React from "react";
import { cn } from "@/lib/utils";

export interface SwitchProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, checked = false, onCheckedChange, disabled, onClick, label, id, ...props }, ref) => {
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
            checked ? "bg-sky-500" : "bg-zinc-800"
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
          "inline-flex min-h-11 items-center gap-2.5 cursor-pointer select-none text-xs text-zinc-300 font-sans",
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
