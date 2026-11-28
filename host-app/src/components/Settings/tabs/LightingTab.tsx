import React from "react";
import {
  PowerOff,
  Check,
  Radio,
  Sun,
  RotateCw,
  Sparkles,
  Flame,
  Activity,
} from "lucide-react";
import { Badge, Button, SettingsRow } from "@/components/ui";
import { COLOR_PALETTES, normalizePaletteId } from "../../../data/palettes";
import { TranslationKey } from "../../../hooks/useI18n";
import { useT } from "../../../contexts/I18nContext";
import {
  useLightingActions,
  useLightingSettings,
} from "../../../contexts/SettingsContext";
import { ButtonAnimationMode } from "../../../types/enums";
import { PALETTE_OFF_ID } from "../../../constants";

const ANIMATION_MODES: Array<{
  id: ButtonAnimationMode;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  icon: React.ElementType;
}> = [
    { id: ButtonAnimationMode.Breathing, titleKey: "animBreathing", descKey: "animBreathingDesc", icon: Radio },
    { id: ButtonAnimationMode.Still, titleKey: "animStill", descKey: "animStillDesc", icon: Sun },
    { id: ButtonAnimationMode.Circle, titleKey: "animCircle", descKey: "animCircleDesc", icon: RotateCw },
    { id: ButtonAnimationMode.Rainbow, titleKey: "animRainbow", descKey: "animRainbowDesc", icon: Sparkles },
    { id: ButtonAnimationMode.Sparkle, titleKey: "animSparkle", descKey: "animSparkleDesc", icon: Flame },
    { id: ButtonAnimationMode.Pulse, titleKey: "animPulse", descKey: "animPulseDesc", icon: Activity },
  ];

export function LightingTab() {
  const t = useT();
  const { selectedPaletteId, selectedAnimationMode } = useLightingSettings();
  const {
    selectPalette: onSelectPalette,
    selectAnimationMode: onSelectAnimationMode,
    turnOffAllStandbyColors: onTurnOffAll,
  } = useLightingActions();
  const handlePaletteSelect = (paletteId: string) => {
    if (paletteId === PALETTE_OFF_ID) {
      onTurnOffAll();
    } else {
      onSelectPalette(paletteId);
    }
  };

  return (
    <div className="space-y-4">
      {/* LED Animation Mode Selection */}
      <SettingsRow
        orientation="vertical"
        title={t("buttonAnimationTitle")}
        description={t("buttonAnimationDesc")}
        className="bg-muted/40 dark:bg-zinc-900/30 rounded-2xl border border-border/80 shadow-sm overflow-hidden gap-3.5 shrink-0"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {ANIMATION_MODES.map((mode) => {
            const isSelected = selectedAnimationMode === mode.id;
            const Icon = mode.icon;

            return (
              <Button
                key={mode.id}
                type="button"
                variant="ghost"
                onClick={() => onSelectAnimationMode(mode.id)}
                className={`h-auto min-h-11 p-3 rounded-xl border flex flex-col items-stretch justify-start gap-2 text-left group relative overflow-hidden whitespace-normal ${isSelected
                    ? "border-sky-500/80 bg-sky-500/10 shadow-[0_0_20px_rgba(14,165,233,0.2)] ring-1 ring-sky-500/40 text-sky-800 dark:text-sky-200 font-bold hover:bg-sky-500/15 hover:text-sky-900 dark:hover:text-sky-100"
                    : "bg-card/70 dark:bg-zinc-950/60 hover:bg-accent border-border/80 hover:border-sky-500/40 text-foreground"
                  }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center ${isSelected
                          ? "bg-sky-500/15 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400"
                          : "bg-secondary text-muted-foreground group-hover:text-foreground"
                        }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold whitespace-nowrap truncate">
                      {t(mode.titleKey)}
                    </span>
                  </div>

                  {isSelected && (
                    <Badge
                      variant="outline"
                      className="text-[10px] h-4 bg-sky-500/15 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40 gap-1 px-1.5 shrink-0"
                    >
                      <Check className="w-2.5 h-2.5 text-sky-700 dark:text-sky-400" />
                      {t("statusActive")}
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground font-normal leading-tight line-clamp-2">
                  {t(mode.descKey)}
                </p>
              </Button>
            );
          })}
        </div>
      </SettingsRow>

      {/* Color Palettes */}
      <SettingsRow
        orientation="vertical"
        title={t("globalColorPalette")}
        description={t("globalColorPaletteDesc")}
        className="bg-muted/40 dark:bg-zinc-900/30 rounded-2xl border border-border/80 shadow-sm overflow-hidden gap-3.5 shrink-0"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {COLOR_PALETTES.map((p) => {
            const isSelected =
              p.id === PALETTE_OFF_ID
                ? selectedPaletteId === PALETTE_OFF_ID
                : normalizePaletteId(selectedPaletteId) === p.id;
            const isOff = p.id === PALETTE_OFF_ID;

            return (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                onClick={() => handlePaletteSelect(p.id)}
                className={`h-auto min-h-11 p-3.5 rounded-xl border flex flex-col items-stretch justify-start gap-2.5 text-left group whitespace-normal ${isSelected
                    ? "border-amber-500/80 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/40 text-amber-900 dark:text-amber-200 font-bold hover:bg-amber-500/15 hover:text-amber-950 dark:hover:text-amber-100"
                    : "bg-card/70 dark:bg-zinc-950/60 hover:bg-accent border-border/80 hover:border-amber-500/40 text-foreground"
                  }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    {isOff ? (
                      <PowerOff className="w-4 h-4 text-muted-foreground shrink-0" />
                    ) : (
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: p.colors[0] }}
                      />
                    )}
                    <span className="text-xs font-bold whitespace-nowrap truncate">
                      {t(p.nameKey)}
                    </span>
                  </div>

                  {isSelected && (
                    <Badge
                      variant="outline"
                      className="text-[10px] h-4 bg-amber-500/15 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40 gap-1 px-1.5"
                    >
                      <Check className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                      {t("statusActive")}
                    </Badge>
                  )}
                </div>

                {!isOff && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {p.colors.map((color, i) => (
                      <span
                        key={i}
                        className={`w-3 h-3 rounded-full border border-black/25 dark:border-black/50 shadow-sm transition-transform ${isSelected
                            ? "scale-110 ring-1 ring-amber-500/80 dark:ring-amber-400/80"
                            : "group-hover:scale-110"
                          }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                )}
              </Button>
            );
          })}
        </div>
      </SettingsRow>
    </div>
  );
}

