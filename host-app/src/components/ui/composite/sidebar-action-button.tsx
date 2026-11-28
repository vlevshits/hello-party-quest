import * as React from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "../primitives/button";
import { cn } from "@/lib/utils";

const HOVER_TONE_CLASSES: Record<"sky" | "amber" | "emerald" | "rose", string> = {
  sky: "hover:text-sky-700 dark:hover:text-sky-300",
  amber: "hover:text-amber-600 dark:hover:text-amber-300",
  emerald: "hover:text-emerald-700 dark:hover:text-emerald-300",
  rose: "hover:text-rose-600 dark:hover:text-rose-300",
};

export interface SidebarActionButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  hoverTone?: "sky" | "amber" | "emerald" | "rose";
  className?: string;
}

export function SidebarActionButton({
  icon,
  label,
  onClick,
  hoverTone = "sky",
  className,
}: SidebarActionButtonProps) {
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={onClick}
      className={cn(
        "w-full justify-between text-xs font-semibold gap-2 bg-card/60 border border-border/80 rounded-xl px-3 min-h-11 group",
        HOVER_TONE_CLASSES[hoverTone],
        className
      )}
    >
      <span className="flex items-center gap-2 min-w-0">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
    </Button>
  );
}
