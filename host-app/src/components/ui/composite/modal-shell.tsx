import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../primitives/dialog";
import { Tabs, TabsList, TabsTrigger } from "../primitives/tabs";
import { IconTile, IconTileTone } from "./icon-tile";
import { FeedbackBadge, FeedbackTone } from "./feedback-badge";
import { cn } from "@/lib/utils";

export type ModalShellSize = "md" | "lg" | "xl" | "fullscreen";

const SIZE_CLASSES: Record<ModalShellSize, string> = {
  md: "max-w-xl",
  lg: "max-w-2xl h-[85vh] max-h-[85vh]",
  xl: "max-w-3xl max-h-[90vh]",
  fullscreen: "w-screen h-[100dvh] max-w-none max-h-none",
};

export interface ModalShellTabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

export interface ModalShellTabsConfig<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  items: ModalShellTabItem<T>[];
  gridColsClassName?: string;
}

export interface ModalShellFeedback {
  message: string | null | undefined;
  tone?: FeedbackTone;
}

export interface ModalShellProps<T extends string = string> {
  open: boolean;
  onClose: () => void;
  closeLabel?: string;
  icon: React.ReactNode;
  tone?: IconTileTone;
  title: React.ReactNode;
  titleBadge?: React.ReactNode;
  description?: React.ReactNode;
  feedback?: ModalShellFeedback;
  headerActions?: React.ReactNode;
  size?: ModalShellSize;
  tabs?: ModalShellTabsConfig<T>;
  overlay?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function ModalShell<T extends string = string>({
  open,
  onClose,
  closeLabel,
  icon,
  tone = "sky",
  title,
  titleBadge,
  description,
  feedback,
  headerActions,
  size = "lg",
  tabs,
  overlay,
  className,
  children,
}: ModalShellProps<T>) {
  const isFullscreen = size === "fullscreen";

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        closeLabel={closeLabel}
        fullscreen={isFullscreen}
        className={cn(
          "flex flex-col min-h-0 bg-popover border-border/80 text-foreground overflow-hidden",
          isFullscreen
            ? "rounded-none sm:rounded-none border-0 shadow-none"
            : "rounded-3xl sm:rounded-3xl p-6 shadow-2xl",
          SIZE_CLASSES[size],
          className
        )}
      >
        {overlay}

        <DialogHeader
          className={cn(
            "flex flex-row flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/80 shrink-0 text-left space-y-0",
            !isFullscreen && "pr-8"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <IconTile tone={tone} size="md">
              {icon}
            </IconTile>
            <div className="min-w-0">
              <DialogTitle className="text-lg font-bold tracking-tight flex items-center gap-2 flex-wrap">
                <span>{title}</span>
                {titleBadge}
              </DialogTitle>
              {description && (
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {description}
                </DialogDescription>
              )}
            </div>
          </div>

          {(feedback?.message || headerActions) && (
            <div className="flex items-center gap-2 shrink-0">
              {feedback && (
                <FeedbackBadge message={feedback.message} tone={feedback.tone} />
              )}
              {headerActions}
            </div>
          )}
        </DialogHeader>

        {tabs ? (
          <Tabs
            value={tabs.value}
            onValueChange={(val) => tabs.onValueChange(val as T)}
            className="flex-1 flex flex-col min-h-0 mt-3 overflow-hidden"
          >
            <TabsList
              className={cn(
                "grid h-auto bg-muted/60 p-1 rounded-2xl border border-border/80 shrink-0",
                tabs.gridColsClassName ?? (tabs.items.length === 2 ? "grid-cols-2" : "grid-cols-3")
              )}
            >
              {tabs.items.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-background dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"
                >
                  {item.icon}
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {children}
          </Tabs>
        ) : (
          children
        )}
      </DialogContent>
    </Dialog>
  );
}
