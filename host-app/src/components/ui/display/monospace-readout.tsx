import * as React from "react";
import { cn } from "../../../lib/utils";

export interface MonospaceReadoutProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: string | number;
  label?: string;
  unit?: string;
  variant?: "sky" | "amber" | "emerald" | "violet" | "red" | "zinc" | "orange" | "yellow" | "green" | "pink" | "rose";
  size?: "sm" | "md" | "lg" | "xl";
}

export function MonospaceReadout({
  value,
  label,
  unit,
  variant = "sky",
  size = "md",
  className,
  ...props
}: MonospaceReadoutProps) {
  const variantColors = {
    sky: "text-sky-400",
    amber: "text-amber-400",
    emerald: "text-emerald-400",
    violet: "text-violet-400",
    red: "text-red-400",
    orange: "text-orange-400",
    yellow: "text-yellow-400",
    green: "text-green-400",
    pink: "text-pink-400",
    rose: "text-rose-400",
    zinc: "text-zinc-300",
  };

  const sizeStyles = {
    sm: "text-xs font-mono font-medium",
    md: "text-sm font-mono font-bold tracking-wider",
    lg: "text-lg font-mono font-bold tracking-wider",
    xl: "text-2xl font-mono font-extrabold tracking-wider",
  };

  return (
    <div className="flex flex-col gap-0.5 inline-flex">
      {label && (
        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
          {label}
        </span>
      )}
      <span
        className={cn(sizeStyles[size], variantColors[variant], className)}
        {...props}
      >
        {value}
        {unit && <span className="text-xs font-sans text-zinc-500 font-normal ml-1">{unit}</span>}
      </span>
    </div>
  );
}
