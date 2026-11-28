import * as React from "react";
import { cn } from "@/lib/utils";

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  labelClassName?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, labelClassName, label, checked, onChange, ...props }, ref) => {
    return (
      <label
        className={cn(
          "inline-flex items-center gap-2 min-h-11 cursor-pointer text-xs text-muted-foreground hover:text-foreground font-sans transition-colors select-none",
          labelClassName
        )}
      >
        <input
          type="checkbox"
          ref={ref}
          checked={checked}
          onChange={onChange}
          className={cn(
            "w-4 h-4 bg-background border-input rounded focus:ring-0 focus:ring-offset-0 text-sky-500 accent-sky-500 cursor-pointer transition-all",
            className
          )}
          {...props}
        />
        {label && <span>{label}</span>}
      </label>
    );
  }
);

Checkbox.displayName = "Checkbox";
