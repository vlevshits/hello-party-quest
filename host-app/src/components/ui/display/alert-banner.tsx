import React from "react";
import { AlertTriangle, Info, CheckCircle2, AlertOctagon } from "lucide-react";
import { cn } from "../../../lib/utils";

export interface AlertBannerProps {
  title: string;
  description?: string;
  variant?: "info" | "warning" | "error" | "success";
  action?: React.ReactNode;
  className?: string;
}

export function AlertBanner({
  title,
  description,
  variant = "warning",
  action,
  className,
}: AlertBannerProps) {
  const variantStyles = {
    warning: "bg-amber-950/20 border-amber-500/40 text-amber-300",
    error: "bg-red-950/20 border-red-500/40 text-red-300",
    info: "bg-sky-950/20 border-sky-500/40 text-sky-300",
    success: "bg-emerald-950/20 border-emerald-500/40 text-emerald-300",
  };

  const icons = {
    warning: AlertTriangle,
    error: AlertOctagon,
    info: Info,
    success: CheckCircle2,
  };

  const Icon = icons[variant];

  return (
    <div
      className={cn(
        "p-3.5 rounded-xl border flex items-start gap-3 text-xs shadow-md backdrop-blur-md",
        variantStyles[variant],
        className
      )}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <h4 className="font-semibold text-xs tracking-wide">{title}</h4>
        {description && (
          <p className="text-[11px] opacity-80 mt-0.5 leading-relaxed font-sans font-normal">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
