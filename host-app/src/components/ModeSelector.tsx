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
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { OperatingMode } from "../modes/types";
import { ConfirmVariant } from "../types/enums";
import { BentoGrid, BentoItem, ConfirmDialog, Button } from "@/components/ui";
import { useT } from "../contexts/I18nContext";
import { useGameSessionActions, useGameSessionState } from "../contexts/GameSessionContext";

export function ModeSelector() {
  const t = useT();
  const { mode, isRoundActive: isGameActive } = useGameSessionState();
  const { switchMode: handleModeChange } = useGameSessionActions();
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
      color: "text-amber-600 dark:text-amber-400",
      selectedClass:
        "border-amber-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(245,158,11,0.15)] ring-1 ring-amber-500/30",
      iconBg: "bg-amber-500/10 border-amber-500/30",
    },
    {
      id: OperatingMode.FirstWin,
      label: t("modeFirstWin"),
      desc: t("modeFirstWinDesc"),
      icon: Trophy,
      color: "text-green-600 dark:text-green-400",
      selectedClass:
        "border-green-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(34,197,94,0.15)] ring-1 ring-green-500/30",
      iconBg: "bg-green-500/10 border-green-500/30",
    },
    {
      id: OperatingMode.PressAll,
      label: t("modePressAll"),
      desc: t("modePressAllDesc"),
      icon: ListTodo,
      color: "text-sky-700 dark:text-sky-400",
      selectedClass:
        "border-sky-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(14,165,233,0.15)] ring-1 ring-sky-500/30",
      iconBg: "bg-sky-500/10 border-sky-500/30",
    },
    {
      id: OperatingMode.ColorMatch,
      label: t("modeColorMatch"),
      desc: t("modeColorMatchDesc"),
      icon: Palette,
      color: "text-pink-600 dark:text-pink-400",
      selectedClass:
        "border-pink-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(236,72,153,0.15)] ring-1 ring-pink-500/30",
      iconBg: "bg-pink-500/10 border-pink-500/30",
    },
    {
      id: OperatingMode.Simon,
      label: t("modeSimon"),
      desc: t("modeSimonDesc"),
      icon: BrainCircuit,
      color: "text-violet-600 dark:text-violet-400",
      selectedClass:
        "border-violet-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(139,92,246,0.15)] ring-1 ring-violet-500/30",
      iconBg: "bg-violet-500/10 border-violet-500/30",
    },
    {
      id: OperatingMode.HotPotato,
      label: t("modeHotPotato"),
      desc: t("modeHotPotatoDesc"),
      icon: Flame,
      color: "text-orange-600 dark:text-orange-400",
      selectedClass:
        "border-orange-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(249,115,22,0.15)] ring-1 ring-orange-500/30",
      iconBg: "bg-orange-500/10 border-orange-500/30",
    },
    {
      id: OperatingMode.FastestFinger,
      label: t("modeFastestFinger"),
      desc: t("modeFastestFingerDesc"),
      icon: Timer,
      color: "text-yellow-700 dark:text-yellow-400",
      selectedClass:
        "border-yellow-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(234,179,8,0.15)] ring-1 ring-yellow-500/30",
      iconBg: "bg-yellow-500/10 border-yellow-500/30",
    },
    {
      id: OperatingMode.WhackMole,
      label: t("modeWhackMole"),
      desc: t("modeWhackMoleDesc"),
      icon: Target,
      color: "text-emerald-700 dark:text-emerald-400",
      selectedClass:
        "border-emerald-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/30",
      iconBg: "bg-emerald-500/10 border-emerald-500/30",
    },
    {
      id: OperatingMode.Elimination,
      label: t("modeElimination"),
      desc: t("modeEliminationDesc"),
      icon: Swords,
      color: "text-red-600 dark:text-red-400",
      selectedClass:
        "border-red-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(239,68,68,0.15)] ring-1 ring-red-500/30",
      iconBg: "bg-red-500/10 border-red-500/30",
    },
    {
      id: OperatingMode.GuessMovie,
      label: t("modeGuessMovie"),
      desc: t("modeGuessMovieDesc"),
      icon: Film,
      color: "text-rose-600 dark:text-rose-400",
      selectedClass:
        "border-rose-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(244,63,94,0.15)] ring-1 ring-rose-500/30",
      iconBg: "bg-rose-500/10 border-rose-500/30",
    },
    {
      id: OperatingMode.GuessPicture,
      label: t("modeGuessPicture"),
      desc: t("modeGuessPictureDesc"),
      icon: ImageIcon,
      color: "text-cyan-700 dark:text-cyan-400",
      selectedClass:
        "border-cyan-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(6,182,212,0.15)] ring-1 ring-cyan-500/30",
      iconBg: "bg-cyan-500/10 border-cyan-500/30",
    },
    {
      id: OperatingMode.Quiz,
      label: t("modeQuiz"),
      desc: t("modeQuizDesc"),
      icon: HelpCircle,
      color: "text-indigo-600 dark:text-indigo-400",
      selectedClass:
        "border-indigo-500/70 bg-card dark:bg-zinc-900/90 shadow-[0_0_12px_rgba(99,102,241,0.15)] ring-1 ring-indigo-500/30",
      iconBg: "bg-indigo-500/10 border-indigo-500/30",
    },
  ];

  const currentModeInfo = modes.find((m) => m.id === mode) ?? modes[0];
  const CurrentIcon = currentModeInfo?.icon;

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
    <section className="mb-6 bg-card/70 dark:bg-card/40 border border-border/80 backdrop-blur-md rounded-3xl p-5 shadow-lg shadow-zinc-900/5 dark:shadow-xl dark:shadow-black/40 transition-all">
      {/* Collapsible Header Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Layers className="w-4 h-4 text-muted-foreground" />
          <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">
            {t("availableModes")}
          </h3>

          {/* Active Mode pill when collapsed */}
          {isCollapsed && currentModeInfo && CurrentIcon && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-background/80 border border-border/80 animate-in fade-in max-w-xs overflow-hidden">
              <CurrentIcon className={`w-3.5 h-3.5 shrink-0 ${currentModeInfo.color}`} />
              <span className="text-xs font-semibold text-foreground truncate">
                {currentModeInfo.label}
              </span>
              {isGameActive && (
                <span className="w-2 h-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.8)] animate-pulse" />
              )}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="gap-1.5 text-xs font-mono"
        >
          <span>{isCollapsed ? t("expandModes") : t("collapseModes")}</span>
          {isCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" />
          )}
        </Button>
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
                  aria-pressed={isSelected}
                  onClick={() => onSelectMode(m.id)}
                  className={
                    isSelected
                      ? m.selectedClass
                      : "bg-card/60 dark:bg-zinc-900/30 border-border/80 hover:border-border hover:bg-accent/50 dark:hover:bg-zinc-800/40"
                  }
                >
                  <div className="flex flex-col w-full">
                    <div className="flex items-center gap-2.5 w-full mb-1.5">
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${isSelected
                            ? m.iconBg
                            : "bg-muted/70 dark:bg-zinc-950/60 border-border text-muted-foreground"
                          }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isSelected ? m.color : "text-muted-foreground"}`} />
                      </div>
                      <span className="font-bold text-xs text-foreground leading-snug truncate flex-1">
                        {m.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed font-sans line-clamp-2">
                      {m.desc}
                    </p>
                  </div>
                </BentoItem>
              );
            })}
          </BentoGrid>
        </div>
      )}

      {/* Confirmation Window Modal when game is active */}
      <ConfirmDialog
        isOpen={pendingMode !== null}
        onClose={() => setPendingMode(null)}
        onConfirm={handleConfirmModeChange}
        title={t("confirmModeChangeTitle")}
        description={t("confirmModeChangeDesc")}
        confirmLabel={t("confirmChangeMode")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Warning}
      />
    </section>
  );
}
