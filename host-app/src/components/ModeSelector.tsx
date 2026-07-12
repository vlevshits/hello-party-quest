import { Zap, Trophy, ListTodo, Palette, BrainCircuit, Flame, Timer, Target, Swords } from "lucide-react";
import { OperatingMode } from "../hooks/useSerialHub";

interface ModeSelectorProps {
  mode: OperatingMode;
  handleModeChange: (mode: OperatingMode) => void;
  t: (key: any) => string;
}

export function ModeSelector({ mode, handleModeChange, t }: ModeSelectorProps) {
  const modes = [
    {
      id: OperatingMode.Simple,
      label: t("modeSimple"),
      desc: t("modeSimpleDesc"),
      icon: Zap,
      color: "text-amber-400",
      selectedClass: "border-amber-500/80 bg-amber-500/5 shadow-[0_0_15px_rgba(245,158,11,0.1)]"
    },
    {
      id: OperatingMode.FirstWin,
      label: t("modeFirstWin"),
      desc: t("modeFirstWinDesc"),
      icon: Trophy,
      color: "text-green-400",
      selectedClass: "border-green-500/80 bg-green-500/5 shadow-[0_0_15px_rgba(34,197,94,0.1)]"
    },
    {
      id: OperatingMode.PressAll,
      label: t("modePressAll"),
      desc: t("modePressAllDesc"),
      icon: ListTodo,
      color: "text-sky-400",
      selectedClass: "border-sky-500/80 bg-sky-500/5 shadow-[0_0_15px_rgba(14,165,233,0.15)]"
    },
    {
      id: OperatingMode.ColorMatch,
      label: t("modeColorMatch"),
      desc: t("modeColorMatchDesc"),
      icon: Palette,
      color: "text-pink-400",
      selectedClass: "border-pink-500/80 bg-pink-500/5 shadow-[0_0_15px_rgba(236,72,153,0.1)]"
    },
    {
      id: OperatingMode.Simon,
      label: t("modeSimon"),
      desc: t("modeSimonDesc"),
      icon: BrainCircuit,
      color: "text-violet-400",
      selectedClass: "border-violet-500/80 bg-violet-500/5 shadow-[0_0_15px_rgba(139,92,246,0.1)]"
    },
    {
      id: OperatingMode.HotPotato,
      label: t("modeHotPotato"),
      desc: t("modeHotPotatoDesc"),
      icon: Flame,
      color: "text-orange-400",
      selectedClass: "border-orange-500/80 bg-orange-500/5 shadow-[0_0_15px_rgba(249,115,22,0.1)]"
    },
    {
      id: OperatingMode.FastestFinger,
      label: t("modeFastestFinger"),
      desc: t("modeFastestFingerDesc"),
      icon: Timer,
      color: "text-yellow-400",
      selectedClass: "border-yellow-500/80 bg-yellow-500/5 shadow-[0_0_15px_rgba(234,179,8,0.1)]"
    },
    {
      id: OperatingMode.WhackMole,
      label: t("modeWhackMole"),
      desc: t("modeWhackMoleDesc"),
      icon: Target,
      color: "text-emerald-400",
      selectedClass: "border-emerald-500/80 bg-emerald-500/5 shadow-[0_0_15px_rgba(16,185,129,0.1)]"
    },
    {
      id: OperatingMode.Elimination,
      label: t("modeElimination"),
      desc: t("modeEliminationDesc"),
      icon: Swords,
      color: "text-red-400",
      selectedClass: "border-red-500/80 bg-red-500/5 shadow-[0_0_15px_rgba(239,68,68,0.1)]"
    },
  ];

  return (
    <section className="mb-6 bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-2xl p-5">
      <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-4 font-sans">
        {t("operatingMode")}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {modes.map((m) => {
          const Icon = m.icon;
          const isSelected = mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => handleModeChange(m.id)}
              className={`flex flex-col items-start text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.98] ${isSelected
                  ? `${m.selectedClass}`
                  : "bg-zinc-900/10 border-zinc-850 hover:bg-zinc-900/40 hover:border-zinc-800 hover:shadow-md hover:shadow-black/10"
                }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <Icon className={`w-4.5 h-4.5 transition-colors ${isSelected ? m.color : "text-zinc-500"}`} />
                <span className="font-semibold text-xs text-zinc-200">{m.label}</span>
              </div>
              <p className="text-[10px] text-zinc-400 leading-normal font-sans">{m.desc}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
