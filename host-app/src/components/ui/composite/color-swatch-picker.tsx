import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Palette } from "lucide-react";
import { isLightHexColor, normalizeHexColor } from "@/data/palettes";
import { cn } from "@/lib/utils";
import { Button } from "../primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../primitives/dropdown-menu";

export interface ColorSwatchPickerProps {
  value: string;
  colors: string[];
  usedColors?: string[];
  onChange: (hexColor: string) => void;
  label: string;
  customColorLabel: string;
  usedLabel?: string;
  disabled?: boolean;
}

export function ColorSwatchPicker({
  value,
  colors,
  usedColors,
  onChange,
  label,
  customColorLabel,
  usedLabel,
  disabled = false,
}: ColorSwatchPickerProps) {
  const [open, setOpen] = useState(false);
  const nativeColorRef = useRef<HTMLInputElement | null>(null);

  const normalizedValue = normalizeHexColor(value);

  const deduplicatedColors = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const color of colors) {
      const hex = normalizeHexColor(color, "");
      if (!hex || seen.has(hex)) continue;
      seen.add(hex);
      result.push(hex);
    }
    return result;
  }, [colors]);

  const usedSet = useMemo(() => {
    const set = new Set<string>();
    for (const color of usedColors ?? []) {
      const hex = normalizeHexColor(color, "");
      if (hex) set.add(hex);
    }
    return set;
  }, [usedColors]);

  return (
    <div className="relative inline-flex shrink-0">
      <input
        ref={nativeColorRef}
        type="color"
        value={normalizedValue}
        onChange={(e) => onChange(e.target.value)}
        aria-label={customColorLabel}
        tabIndex={-1}
        className="sr-only pointer-events-none"
        disabled={disabled}
      />

      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={`${label}: ${normalizedValue.toUpperCase()}`}
            title={label}
            className="min-h-11 h-11 px-2.5 gap-1.5 rounded-xl bg-card/80 dark:bg-zinc-900/80 border-border dark:border-zinc-700/60 hover:border-foreground/40 dark:hover:border-zinc-500 shrink-0"
          >
            <span
              className="w-5 h-5 rounded-full border border-black/15 dark:border-white/30 shrink-0"
              style={{
                backgroundColor: normalizedValue,
                boxShadow: `0 0 8px ${normalizedValue}66`,
              }}
            />
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="z-[60] w-[232px] p-3 rounded-2xl bg-popover/95 backdrop-blur-xl border border-border shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold truncate">
              {label}
            </span>
            <span className="font-mono text-[11px] uppercase text-muted-foreground shrink-0">
              {normalizedValue}
            </span>
          </div>

          <div
            role="group"
            aria-label={label}
            className="grid grid-cols-4 gap-1 mt-2 justify-items-center"
          >
            {deduplicatedColors.map((hex) => {
              const isSelected = normalizedValue === hex;
              const isUsed = usedSet.has(hex);
              const isLight = isLightHexColor(hex);
              const swatchLabel = `${label} ${hex.toUpperCase()}${
                !isSelected && isUsed && usedLabel ? ` (${usedLabel})` : ""
              }`;

              return (
                <Button
                  key={hex}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-pressed={isSelected}
                  aria-label={swatchLabel}
                  title={swatchLabel}
                  onClick={() => {
                    onChange(hex);
                    setOpen(false);
                  }}
                  className="min-h-11 min-w-11 h-11 w-11 p-0 rounded-xl hover:bg-accent"
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center border transition-transform",
                      isSelected
                        ? "scale-110 border-foreground ring-2 ring-foreground/40 dark:border-white dark:ring-white/50"
                        : isUsed
                          ? "border-black/20 dark:border-white/25 opacity-80 hover:opacity-100"
                          : "border-black/15 dark:border-white/20"
                    )}
                    style={{ backgroundColor: hex }}
                  >
                    {isSelected ? (
                      <Check
                        className={cn(
                          "w-3.5 h-3.5 stroke-[3]",
                          isLight ? "text-zinc-950" : "text-white"
                        )}
                      />
                    ) : isUsed ? (
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          isLight ? "bg-zinc-950/80" : "bg-white/85"
                        )}
                      />
                    ) : null}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="mt-2 pt-2 border-t border-border/80">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                nativeColorRef.current?.click();
                setOpen(false);
              }}
              className="w-full justify-between px-2.5 rounded-xl text-xs text-foreground hover:text-foreground hover:bg-accent"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Palette className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                <span className="truncate">{customColorLabel}</span>
              </span>
              <span className="font-mono text-[11px] uppercase text-muted-foreground shrink-0">
                {normalizedValue}
              </span>
            </Button>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
