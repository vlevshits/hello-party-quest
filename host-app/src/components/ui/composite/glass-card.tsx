import * as React from "react";
import { cn } from "../../../lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "active" | "danger" | "success" | "warning";
}

export function GlassCard({
  className,
  variant = "default",
  children,
  ...props
}: GlassCardProps) {
  const variantStyles = {
    default: "bg-card/80 border-border/80 hover:border-border hover:bg-card/90 shadow-lg shadow-zinc-900/5 dark:bg-zinc-900/40 dark:border-zinc-800/80 dark:hover:border-zinc-700/80 dark:hover:bg-zinc-900/50 dark:shadow-xl dark:shadow-black/30",
    active: "bg-sky-500/10 border-sky-500/85 ring-1 ring-sky-500/40 shadow-[0_0_25px_rgba(14,165,233,0.2)]",
    danger: "bg-red-500/10 border-red-500/85 ring-1 ring-red-500/40 shadow-[0_0_25px_rgba(239,68,68,0.2)]",
    success: "bg-emerald-500/10 border-emerald-500/85 ring-1 ring-emerald-500/40 shadow-[0_0_25px_rgba(16,185,129,0.2)]",
    warning: "bg-amber-500/10 border-amber-500/85 ring-1 ring-amber-500/40 shadow-[0_0_25px_rgba(245,158,11,0.2)]",
  };

  return (
    <div
      className={cn(
        "backdrop-blur-md rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all duration-300",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function GlassCardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex justify-between items-start w-full gap-2", className)} {...props}>
      {children}
    </div>
  );
}

export function GlassCardBody({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col gap-3 text-xs flex-1", className)} {...props}>
      {children}
    </div>
  );
}

export function GlassCardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center gap-2 border-t border-border/80 pt-3 mt-auto", className)} {...props}>
      {children}
    </div>
  );
}

GlassCard.Header = GlassCardHeader;
GlassCard.Body = GlassCardBody;
GlassCard.Footer = GlassCardFooter;
