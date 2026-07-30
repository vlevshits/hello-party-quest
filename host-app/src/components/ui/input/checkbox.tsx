import * as React from "react";
import { cn } from "../../../lib/utils";

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, checked, onChange, ...props }, ref) => {
    return (
      <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-zinc-400 hover:text-zinc-200 font-sans transition-colors select-none">
        <input
          type="checkbox"
          ref={ref}
          checked={checked}
          onChange={onChange}
          className={cn(
            "w-4 h-4 bg-zinc-900 border-zinc-800 rounded focus:ring-0 focus:ring-offset-0 text-sky-500 accent-sky-500 cursor-pointer transition-all",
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
