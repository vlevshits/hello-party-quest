import { Palette, PowerOff, Sparkles } from "lucide-react";
import { ButtonBox } from "../../modes/types";
import { COLOR_PALETTES } from "../../data/palettes";

interface SidebarStandbySectionProps {
  boxes: ButtonBox[];
  onTurnOffAll: () => void;
  selectedPaletteId?: string | null;
  onSelectPalette?: (paletteId: string) => void;
  onApplyPalette?: (paletteId: string) => void;
  t: (key: any) => string;
}

export function SidebarStandbySection({
  selectedPaletteId = "neon",
  onSelectPalette,
  onApplyPalette,
  t
}: SidebarStandbySectionProps) {
  const handlePaletteClick = (paletteId: string) => {
    if (onSelectPalette) {
      onSelectPalette(paletteId);
    } else if (onApplyPalette) {
      onApplyPalette(paletteId);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-amber-400" />
          {t("standbyLighting")}
        </span>
      </div>

      <div className="bg-zinc-950/40 rounded-2xl p-3 border border-zinc-800/80 flex flex-col gap-2">
        <span className="text-[10px] text-zinc-500 font-mono flex items-center gap-1 mb-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          {t("applyPalette")}
        </span>

        <div className="flex flex-col gap-1.5">
          {COLOR_PALETTES.map((p) => {
            const isSelected = selectedPaletteId === p.id;
            const isOff = p.id === "off";

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePaletteClick(p.id)}
                className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer group ${
                  isSelected
                    ? "border-amber-500/80 bg-amber-500/10 shadow-[0_0_15px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/40 text-amber-200 font-semibold"
                    : "bg-zinc-900/60 hover:bg-zinc-800/80 border-zinc-800/80 hover:border-amber-500/40 text-zinc-300"
                }`}
              >
                <span className="text-xs font-medium whitespace-nowrap">
                  {t(p.nameKey)}
                </span>

                {isOff ? (
                  <PowerOff className="w-4 h-4 text-zinc-400 shrink-0" />
                ) : (
                  <div className="flex items-center gap-1">
                    {p.colors.map((color, i) => (
                      <span
                        key={i}
                        className={`w-3 h-3 rounded-full border border-black/40 shadow-sm transition-transform ${
                          isSelected ? "scale-110 ring-1 ring-amber-400/50" : "group-hover:scale-110"
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
