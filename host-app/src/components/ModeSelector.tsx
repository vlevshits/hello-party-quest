import { useState, useEffect } from "react";
import {
  Zap,
  Trophy,
  ListTodo,
  Palette,
  BrainCircuit,
  Flame,
  Timer,
  Target,
  Swords,
  Film,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { OperatingMode } from "../modes/types";
import { BentoGrid, BentoItem } from "./ui/layout/bento-grid";
import { Modal } from "./ui/display/modal";

interface ModeSelectorProps {
  mode: OperatingMode;
  handleModeChange: (mode: OperatingMode) => void;
  isGameActive?: boolean;
  t: (key: any) => string;
}

export function ModeSelector({
  mode,
  handleModeChange,
  isGameActive = false,
  t,
}: ModeSelectorProps) {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [pendingMode, setPendingMode] = useState<OperatingMode | null>(null);

  // Automatically collapse when game starts
  useEffect(() => {
    if (isGameActive) {
      setIsCollapsed(true);
    }
  }, [isGameActive]);

  const modes = [
    {
      id: OperatingMode.Simple,
      label: t("modeSimple"),
      desc: t("modeSimpleDesc"),
      icon: Zap,
      color: "text-amber-400",
      selectedClass:
        "border-amber-500/85 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/40",
      hoverClass:
        "hover:border-amber-500/40 hover:bg-amber-500/5 hover:shadow-md hover:shadow-amber-500/5",
      dotClass: "bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]",
    },
    {
      id: OperatingMode.FirstWin,
      label: t("modeFirstWin"),
      desc: t("modeFirstWinDesc"),
      icon: Trophy,
      color: "text-green-400",
      selectedClass:
        "border-green-500/85 bg-green-500/10 shadow-[0_0_20px_rgba(34,197,94,0.2)] ring-1 ring-green-500/40",
      hoverClass:
        "hover:border-green-500/40 hover:bg-green-500/5 hover:shadow-md hover:shadow-green-500/5",
      dotClass: "bg-green-400 shadow-[0_0_8px_rgba(34,197,94,0.8)]",
    },
    {
      id: OperatingMode.PressAll,
      label: t("modePressAll"),
      desc: t("modePressAllDesc"),
      icon: ListTodo,
      color: "text-sky-400",
      selectedClass:
        "border-sky-500/85 bg-sky-500/10 shadow-[0_0_20px_rgba(14,165,233,0.2)] ring-1 ring-sky-500/40",
      hoverClass:
        "hover:border-sky-500/40 hover:bg-sky-500/5 hover:shadow-md hover:shadow-sky-500/5",
      dotClass: "bg-sky-400 shadow-[0_0_8px_rgba(14,165,233,0.8)]",
    },
    {
      id: OperatingMode.ColorMatch,
      label: t("modeColorMatch"),
      desc: t("modeColorMatchDesc"),
      icon: Palette,
      color: "text-pink-400",
      selectedClass:
        "border-pink-500/85 bg-pink-500/10 shadow-[0_0_20px_rgba(236,72,153,0.2)] ring-1 ring-pink-500/40",
      hoverClass:
        "hover:border-pink-500/40 hover:bg-pink-500/5 hover:shadow-md hover:shadow-pink-500/5",
      dotClass: "bg-pink-400 shadow-[0_0_8px_rgba(236,72,153,0.8)]",
    },
    {
      id: OperatingMode.Simon,
      label: t("modeSimon"),
      desc: t("modeSimonDesc"),
      icon: BrainCircuit,
      color: "text-violet-400",
      selectedClass:
        "border-violet-500/85 bg-violet-500/10 shadow-[0_0_20px_rgba(139,92,246,0.2)] ring-1 ring-violet-500/40",
      hoverClass:
        "hover:border-violet-500/40 hover:bg-violet-500/5 hover:shadow-md hover:shadow-violet-500/5",
      dotClass: "bg-violet-400 shadow-[0_0_8px_rgba(139,92,246,0.8)]",
    },
    {
      id: OperatingMode.HotPotato,
      label: t("modeHotPotato"),
      desc: t("modeHotPotatoDesc"),
      icon: Flame,
      color: "text-orange-400",
      selectedClass:
        "border-orange-500/85 bg-orange-500/10 shadow-[0_0_20px_rgba(249,115,22,0.2)] ring-1 ring-orange-500/40",
      hoverClass:
        "hover:border-orange-500/40 hover:bg-orange-500/5 hover:shadow-md hover:shadow-orange-500/5",
      dotClass: "bg-orange-400 shadow-[0_0_8px_rgba(249,115,22,0.8)]",
    },
    {
      id: OperatingMode.FastestFinger,
      label: t("modeFastestFinger"),
      desc: t("modeFastestFingerDesc"),
      icon: Timer,
      color: "text-yellow-400",
      selectedClass:
        "border-yellow-500/85 bg-yellow-500/10 shadow-[0_0_20px_rgba(234,179,8,0.2)] ring-1 ring-yellow-500/40",
      hoverClass:
        "hover:border-yellow-500/40 hover:bg-yellow-500/5 hover:shadow-md hover:shadow-yellow-500/5",
      dotClass: "bg-yellow-400 shadow-[0_0_8px_rgba(234,179,8,0.8)]",
    },
    {
      id: OperatingMode.WhackMole,
      label: t("modeWhackMole"),
      desc: t("modeWhackMoleDesc"),
      icon: Target,
      color: "text-emerald-400",
      selectedClass:
        "border-emerald-500/85 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.2)] ring-1 ring-emerald-500/40",
      hoverClass:
        "hover:border-emerald-500/40 hover:bg-emerald-500/5 hover:shadow-md hover:shadow-emerald-500/5",
      dotClass: "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]",
    },
    {
      id: OperatingMode.Elimination,
      label: t("modeElimination"),
      desc: t("modeEliminationDesc"),
      icon: Swords,
      color: "text-red-400",
      selectedClass:
        "border-red-500/85 bg-red-500/10 shadow-[0_0_20px_rgba(239,68,68,0.2)] ring-1 ring-red-500/40",
      hoverClass:
        "hover:border-red-500/40 hover:bg-red-500/5 hover:shadow-md hover:shadow-red-500/5",
      dotClass: "bg-red-400 shadow-[0_0_8px_rgba(239,68,68,0.8)]",
    },
    {
      id: OperatingMode.GuessMovie,
      label: t("modeGuessMovie"),
      desc: t("modeGuessMovieDesc"),
      icon: Film,
      color: "text-rose-400",
      selectedClass:
        "border-rose-500/85 bg-rose-500/10 shadow-[0_0_20px_rgba(244,63,94,0.2)] ring-1 ring-rose-500/40",
      hoverClass:
        "hover:border-rose-500/40 hover:bg-rose-500/5 hover:shadow-md hover:shadow-rose-500/5",
      dotClass: "bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.8)]",
    },
    {
      id: OperatingMode.GuessPicture,
      label: t("modeGuessPicture"),
      desc: t("modeGuessPictureDesc"),
      icon: ImageIcon,
      color: "text-cyan-400",
      selectedClass:
        "border-cyan-500/85 bg-cyan-500/10 shadow-[0_0_20px_rgba(6,182,212,0.2)] ring-1 ring-cyan-500/40",
      hoverClass:
        "hover:border-cyan-500/40 hover:bg-cyan-500/5 hover:shadow-md hover:shadow-cyan-500/5",
      dotClass: "bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)]",
    },
  ];

  const currentModeInfo = modes.find((m) => m.id === mode) || modes[0];
  const CurrentIcon = currentModeInfo.icon;

  const onSelectMode = (targetMode: OperatingMode) => {
    if (targetMode === mode) return;
    if (isGameActive) {
      setPendingMode(targetMode);
    } else {
      handleModeChange(targetMode);
    }
  };

  const handleConfirmModeChange = () => {
    if (pendingMode) {
      handleModeChange(pendingMode);
      setPendingMode(null);
    }
  };

  return (
    <section className="mb-6 bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-3xl p-5 shadow-xl shadow-black/40 transition-all">
      {/* Collapsible Header Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Layers className="w-4 h-4 text-zinc-400" />
          <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
            {t("availableModes")}
          </h3>

          {/* Active Mode pill when collapsed */}
          {isCollapsed && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-950/80 border border-zinc-800 animate-in fade-in max-w-xs overflow-hidden">
              <CurrentIcon className={`w-3.5 h-3.5 shrink-0 ${currentModeInfo.color}`} />
              <span className="text-xs font-semibold text-zinc-200 truncate">
                {currentModeInfo.label}
              </span>
              {isGameActive && (
                <span className="w-2 h-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.8)] animate-pulse" />
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-950/60 hover:bg-zinc-800/80 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-xs font-mono transition-all cursor-pointer shrink-0"
        >
          <span>{isCollapsed ? t("expandModes") : t("collapseModes")}</span>
          {isCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" />
          )}
        </button>
      </div>

      {/* Expanded Bento Grid */}
      {!isCollapsed && (
        <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <BentoGrid>
            {modes.map((m) => {
              const Icon = m.icon;
              const isSelected = mode === m.id;
              return (
                <BentoItem
                  key={m.id}
                  onClick={() => onSelectMode(m.id)}
                  className={
                    isSelected
                      ? m.selectedClass
                      : `bg-zinc-900/20 border-zinc-800/80 ${m.hoverClass}`
                  }
                >
                  <div className="flex items-start justify-between w-full mb-2 gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? m.color
                            : "text-zinc-500 group-hover:text-zinc-300"
                        }`}
                      />
                      <span className="font-semibold text-xs text-zinc-200 leading-snug break-words">
                        {m.label}
                      </span>
                    </div>
                    {isSelected && (
                      <span
                        className={`w-2 h-2 shrink-0 rounded-full ${m.dotClass} animate-pulse mt-1`}
                      />
                    )}
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-normal font-sans">
                    {m.desc}
                  </p>
                </BentoItem>
              );
            })}
          </BentoGrid>
        </div>
      )}

      {/* Confirmation Window Modal when game is active */}
      <Modal
        isOpen={pendingMode !== null}
        onClose={() => setPendingMode(null)}
        onConfirm={handleConfirmModeChange}
        title={t("confirmModeChangeTitle")}
        description={t("confirmModeChangeDesc")}
        confirmLabel={t("confirmChangeMode")}
        cancelLabel={t("cancel")}
        variant="warning"
      />
    </section>
  );
}
