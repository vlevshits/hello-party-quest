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
        "flex items-center gap-1 bg-zinc-900 border border-zinc-800/80 rounded-xl p-0.5 font-mono select-none shadow-inner",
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
                ? "bg-zinc-800 text-sky-400 font-bold shadow shadow-black/30 border border-zinc-700/50"
                : "text-zinc-500 hover:text-zinc-300"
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
