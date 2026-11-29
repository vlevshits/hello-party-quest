import { Minus, Plus } from "lucide-react";
import { cn } from "../../../lib/utils";

export interface StepperProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
  className?: string;
  valueClassName?: string;
  variant?: "sky" | "amber" | "green" | "pink" | "violet" | "orange" | "yellow" | "emerald" | "red" | "rose" | "indigo";
  disabled?: boolean;
}

const variantColors = {
  amber: "text-amber-600 dark:text-amber-400",
  green: "text-green-600 dark:text-green-400",
  sky: "text-sky-700 dark:text-sky-400",
  pink: "text-pink-600 dark:text-pink-400",
  violet: "text-violet-600 dark:text-violet-400",
  orange: "text-orange-600 dark:text-orange-400",
  yellow: "text-yellow-700 dark:text-yellow-400",
  emerald: "text-emerald-700 dark:text-emerald-400",
  red: "text-red-600 dark:text-red-400",
  rose: "text-rose-600 dark:text-rose-400",
  indigo: "text-indigo-600 dark:text-indigo-400",
};

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 999,
  step = 1,
  unit,
  label,
  className,
  valueClassName,
  variant,
  disabled = false,
}: StepperProps) {
  const handleDecrement = () => {
    if (disabled) return;
    const next = Math.max(min, Number((value - step).toFixed(2)));
    onChange(next);
  };

  const handleIncrement = () => {
    if (disabled) return;
    const next = Math.min(max, Number((value + step).toFixed(2)));
    onChange(next);
  };

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {label && (
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider font-sans">
          {label}
        </span>
      )}
      <div className="flex items-center gap-1.5 bg-muted/60 dark:bg-zinc-950 border border-border rounded-xl p-1 shadow-inner">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={disabled || value <= min}
          className="min-h-11 min-w-11 flex items-center justify-center rounded-lg bg-card hover:bg-accent text-foreground dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.03] active:scale-[0.96] transition-all cursor-pointer"
          aria-label={label ? `${label} -` : "-"}
        >
          <Minus className="w-4 h-4" />
        </button>

        <span className={cn("flex-1 text-center font-mono text-xs font-bold px-1 tabular-nums", valueClassName || (variant ? variantColors[variant] : "text-foreground"))}>
          {value}
          {unit ? <span className="text-[10px] text-muted-foreground font-sans ml-1">{unit}</span> : ""}
        </span>

        <button
          type="button"
          onClick={handleIncrement}
          disabled={disabled || value >= max}
          className="min-h-11 min-w-11 flex items-center justify-center rounded-lg bg-card hover:bg-accent text-foreground dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.03] active:scale-[0.96] transition-all cursor-pointer"
          aria-label={label ? `${label} +` : "+"}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
