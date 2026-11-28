import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  size?: "sm" | "md";
}

export type SegmentedButtonProps<T extends string | number> = SegmentedControlProps<T>;

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  className,
  size = "sm",
}: SegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 bg-muted dark:bg-zinc-900 border border-border/80 rounded-xl p-0.5 font-mono select-none shadow-inner",
        className
      )}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(opt.value)}
            className={cn(
              "rounded-lg transition-all duration-200 cursor-pointer font-semibold hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              size === "sm" ? "px-2.5 py-1 text-[10px]" : "min-h-11 px-3.5 py-1.5 text-xs",
              isSelected
                ? "bg-background dark:bg-zinc-800 text-sky-700 dark:text-sky-400 font-bold shadow-sm dark:shadow-black/30 border border-border/80 dark:border-zinc-700/50"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export const SegmentedButton = SegmentedControl;
