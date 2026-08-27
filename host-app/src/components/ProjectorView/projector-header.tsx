import { Radio } from "lucide-react";
import { OperatingMode } from "../../modes/types";

interface ProjectorHeaderProps {
  mode: OperatingMode;
  t: (key: any) => string;
  projectorTitle?: string;
}

export function ProjectorHeader({ mode, t, projectorTitle = "QUEST SPECTATOR" }: ProjectorHeaderProps) {
  const modeInfo = {
    [OperatingMode.Simple]: { label: t("modeSimple"), color: "from-amber-500 to-yellow-600" },
    [OperatingMode.FirstWin]: { label: t("modeFirstWin"), color: "from-green-500 to-emerald-600" },
    [OperatingMode.PressAll]: { label: t("modePressAll"), color: "from-sky-500 to-blue-600" },
    [OperatingMode.ColorMatch]: { label: t("modeColorMatch"), color: "from-pink-500 to-rose-600" },
    [OperatingMode.Simon]: { label: t("modeSimon"), color: "from-violet-500 to-purple-600" },
    [OperatingMode.HotPotato]: { label: t("modeHotPotato"), color: "from-orange-500 to-amber-600" },
    [OperatingMode.FastestFinger]: { label: t("modeFastestFinger"), color: "from-yellow-500 to-amber-600" },
    [OperatingMode.WhackMole]: { label: t("modeWhackMole"), color: "from-emerald-500 to-teal-600" },
    [OperatingMode.Elimination]: { label: t("modeElimination"), color: "from-red-600 to-rose-600" },
    [OperatingMode.GuessMovie]: { label: t("modeGuessMovie"), color: "from-rose-500 to-pink-600" },
    [OperatingMode.GuessPicture]: { label: t("modeGuessPicture"), color: "from-cyan-500 to-blue-600" },
  };

  const currentModeInfo = modeInfo[mode] || { label: "Unknown", color: "from-zinc-500 to-zinc-600" };

  return (
    <header className="relative z-10 flex justify-between items-center border-b border-zinc-900 pb-5 select-none">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <Radio className="w-5 h-5 text-white animate-pulse" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wider text-zinc-200 font-mono uppercase">
            {projectorTitle || "QUEST SPECTATOR"}
          </h1>
          <p className="text-xs text-emerald-400 font-mono flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
            {t("projectorTitle")}
          </p>
        </div>
      </div>

      <div className={`px-5 py-2 rounded-full bg-gradient-to-r ${currentModeInfo.color} text-white font-bold text-xs uppercase tracking-widest shadow-lg shadow-black/30 flex items-center gap-2 border border-white/10 font-mono`}>
        <span>{currentModeInfo.label}</span>
      </div>
    </header>
  );
}
