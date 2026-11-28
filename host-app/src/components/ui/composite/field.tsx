import * as React from "react";
import { cn } from "@/lib/utils";

export interface FieldProps {
  label?: string;
  error?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, error, htmlFor, className, children }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1 w-full", className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans"
        >
          {label}
        </label>
      )}
      {children}
      {error && <span className="text-[10px] text-red-600 dark:text-red-400 font-sans">{error}</span>}
    </div>
  );
}
