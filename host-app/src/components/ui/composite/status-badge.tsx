import { cn } from "../../../lib/utils";

export interface StatusBadgeProps {
  label: React.ReactNode;
  variant?: "success" | "warning" | "danger" | "info" | "neutral" | "winner";
  pulse?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

export function StatusBadge({
  label,
  variant = "neutral",
  pulse = false,
  className,
  icon,
}: StatusBadgeProps) {
  const variantStyles = {
    winner:
      "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.2)]",
    success:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.2)]",
    danger:
      "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]",
    warning:
      "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30 shadow-[0_0_10px_rgba(249,115,22,0.2)]",
    info:
      "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30 shadow-[0_0_10px_rgba(14,165,233,0.2)]",
    neutral:
      "bg-secondary text-muted-foreground border-border",
  };

  const dotColors = {
    winner: "bg-amber-500 dark:bg-amber-400",
    success: "bg-emerald-500 dark:bg-emerald-400",
    danger: "bg-red-500 dark:bg-red-400",
    warning: "bg-orange-500 dark:bg-orange-400",
    info: "bg-sky-500 dark:bg-sky-400",
    neutral: "bg-zinc-500",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 text-[9px] font-bold px-2.5 py-0.5 rounded-full border tracking-wider uppercase select-none font-mono",
        variantStyles[variant],
        pulse && variant === "winner" && "animate-pulse",
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span
            className={cn(
              "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
              dotColors[variant]
            )}
          />
          <span
            className={cn(
              "relative inline-flex rounded-full h-1.5 w-1.5",
              dotColors[variant]
            )}
          />
        </span>
      )}
      {icon}
      <span>{label}</span>
    </span>
  );
}
