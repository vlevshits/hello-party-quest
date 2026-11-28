import { cn } from "../../../lib/utils";

export interface ProgressProps {
  value: number; // 0 to 100
  max?: number;
  label?: string;
  subLabel?: string;
  variant?: "sky" | "amber" | "emerald" | "violet" | "red" | "pink" | "rose" | "yellow";
  className?: string;
}

export function Progress({
  value,
  max = 100,
  label,
  subLabel,
  variant = "sky",
  className,
}: ProgressProps) {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));

  const variantGradients = {
    sky: "bg-gradient-to-r from-sky-500 to-indigo-500",
    amber: "bg-gradient-to-r from-amber-500 to-orange-500",
    emerald: "bg-gradient-to-r from-emerald-500 to-teal-500",
    violet: "bg-gradient-to-r from-violet-500 to-purple-500",
    red: "bg-gradient-to-r from-red-500 to-rose-600",
    pink: "bg-gradient-to-r from-pink-500 to-rose-500",
    rose: "bg-gradient-to-r from-rose-500 to-pink-600",
    yellow: "bg-gradient-to-r from-yellow-500 to-amber-500",
  };

  return (
    <div className={cn("flex flex-col gap-1.5 w-full", className)}>
      {(label || subLabel) && (
        <div className="flex justify-between items-center text-xs font-mono">
          {label && <span className="text-muted-foreground text-[10px] uppercase font-sans font-bold tracking-wider">{label}</span>}
          {subLabel && <span className="text-foreground font-semibold">{subLabel}</span>}
        </div>
      )}
      <div className="w-full h-2 bg-muted dark:bg-zinc-950 rounded-full border border-border/80 p-0.5 overflow-hidden shadow-inner">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300 ease-out shadow-sm",
            variantGradients[variant]
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
