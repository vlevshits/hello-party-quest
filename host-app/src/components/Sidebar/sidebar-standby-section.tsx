import { Palette, PowerOff, Sparkles } from "lucide-react";
import { Button } from "../ui/button/button";
import { ButtonBox } from "../../modes/types";

interface SidebarStandbySectionProps {
  boxes: ButtonBox[];
  onTurnOffAll: () => void;
  onApplyPalette: (colors: string[]) => void;
  t: (key: any) => string;
}

export const COLOR_PALETTES = [
  {
    id: "neon",
    nameKey: "paletteNeon",
    colors: ["#ef4444", "#10b981", "#ec4899", "#eab308", "#3b82f6", "#a855f7"]
  },
  {
    id: "sunset",
    nameKey: "paletteSunset",
    colors: ["#ff4500", "#06b6d4", "#eab308", "#8b5cf6", "#f43f5e", "#10b981"]
  },
  {
    id: "aurora",
    nameKey: "paletteAurora",
    colors: ["#3b82f6", "#f97316", "#10b981", "#d946ef", "#eab308", "#6366f1"]
  }
];

export function SidebarStandbySection({
  boxes,
  onTurnOffAll,
  onApplyPalette,
  t
}: SidebarStandbySectionProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-amber-400" />
          {t("standbyLighting")}
        </span>
      </div>

      <div className="bg-zinc-950/40 rounded-2xl p-3 border border-zinc-800/80 flex flex-col gap-3">
        {/* Turn Off All LEDs button */}
        <Button
          variant="secondary"
          size="sm"
          onClick={onTurnOffAll}
          disabled={boxes.length === 0}
          className="w-full justify-center text-xs font-semibold gap-2 border-zinc-800 hover:border-red-500/40 hover:text-red-400 transition-all cursor-pointer"
        >
          <PowerOff className="w-3.5 h-3.5 text-zinc-400" />
          <span>{t("turnOffLeds")}</span>
        </Button>

        {/* Preset Palettes */}
        <div className="flex flex-col gap-2">
          <span className="text-[10px] text-zinc-500 font-mono flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            {t("applyPalette")}
          </span>

          <div className="flex flex-col gap-1.5">
            {COLOR_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplyPalette(p.colors)}
                disabled={boxes.length === 0}
                className="w-full p-2 rounded-xl bg-zinc-900/60 hover:bg-zinc-800/80 border border-zinc-800/80 hover:border-amber-500/40 flex items-center justify-between gap-2 transition-all cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-xs text-zinc-300 font-medium group-hover:text-zinc-100">
                  {t(p.nameKey)}
                </span>
                <div className="flex items-center gap-1">
                  {p.colors.map((color, i) => (
                    <span
                      key={i}
                      className="w-3 h-3 rounded-full border border-black/40 shadow-sm transition-transform group-hover:scale-110"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
