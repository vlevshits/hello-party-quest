import React from "react";
import { AlertTriangle, Info, CheckCircle2, AlertOctagon } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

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
  const alertVariant =
    variant === "error"
      ? "destructive"
      : variant === "warning"
      ? "warning"
      : variant === "info"
      ? "info"
      : "success";

  const icons = {
    warning: AlertTriangle,
    error: AlertOctagon,
    info: Info,
    success: CheckCircle2,
  };

  const Icon = icons[variant];

  return (
    <Alert
      variant={alertVariant}
      className={cn("flex items-start justify-between gap-3 shadow-md", className)}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <div className="flex-1 min-w-0">
        <AlertTitle>{title}</AlertTitle>
        {description && <AlertDescription>{description}</AlertDescription>}
      </div>
      {action && <div className="shrink-0 pl-2">{action}</div>}
    </Alert>
  );
}
