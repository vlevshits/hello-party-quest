import * as React from "react";
import { cn } from "../../../lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  label?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, label, children, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1 w-full">
        {label && (
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
            {label}
          </label>
        )}
        <select
          ref={ref}
          className={cn(
            "w-full bg-zinc-900 border border-zinc-800 rounded-xl p-2 text-xs text-zinc-300 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-transparent transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            className
          )}
          {...props}
        >
          {children
            ? children
            : options?.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))}
        </select>
      </div>
    );
  }
);

Select.displayName = "Select";
