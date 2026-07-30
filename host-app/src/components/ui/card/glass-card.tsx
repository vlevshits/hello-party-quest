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
    default: "bg-zinc-900/30 border-zinc-800/80 hover:border-zinc-700",
    active: "bg-sky-950/10 border-sky-500/80 ring-1 ring-sky-500/30 shadow-[0_0_25px_rgba(14,165,233,0.15)]",
    danger: "bg-red-950/10 border-red-500/80 ring-1 ring-red-500/30 shadow-[0_0_25px_rgba(239,68,68,0.25)]",
    success: "bg-emerald-950/10 border-emerald-500/80 ring-1 ring-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.25)]",
    warning: "bg-amber-950/10 border-amber-500/80 ring-1 ring-amber-500/30 shadow-[0_0_25px_rgba(245,158,11,0.25)]",
  };

  return (
    <div
      className={cn(
        "backdrop-blur-md rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all duration-300 shadow-lg",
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
    <div className={cn("flex items-center gap-2 border-t border-zinc-800/80 pt-3 mt-auto", className)} {...props}>
      {children}
    </div>
  );
}

GlassCard.Header = GlassCardHeader;
GlassCard.Body = GlassCardBody;
GlassCard.Footer = GlassCardFooter;
