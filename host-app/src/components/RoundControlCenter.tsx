import { AlertCircle } from "lucide-react";
import { ButtonBox, OperatingMode, GameStateSync } from "../modes/types";
import { cn } from "../lib/utils";
import { AdminControls as SimpleControls } from "./modes/simple/admin-controls";
import { AdminControls as FirstWinControls } from "./modes/firstWin/admin-controls";
import { AdminControls as PressAllControls } from "./modes/pressAll/admin-controls";
import { AdminControls as ColorMatchControls } from "./modes/colorMatch/admin-controls";
import { AdminControls as SimonControls } from "./modes/simon/admin-controls";
import { AdminControls as HotPotatoControls } from "./modes/hotPotato/admin-controls";
import { AdminControls as FastestFingerControls } from "./modes/fastestFinger/admin-controls";
import { AdminControls as WhackMoleControls } from "./modes/whackMole/admin-controls";
import { AdminControls as EliminationControls } from "./modes/elimination/admin-controls";
import { AdminControls as GuessMovieControls } from "./modes/guessMovie/admin-controls";
import { AdminControls as GuessPictureControls } from "./modes/guessPicture/admin-controls";

interface RoundControlCenterProps {
  mode: OperatingMode;
  boxes: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  onResetPressed?: () => void;
}

const MODE_ACCENT_STYLES: Record<OperatingMode, { border: string; glow: string }> = {
  [OperatingMode.Simple]: {
    border: "border-amber-500/30 hover:border-amber-500/50",
    glow: "shadow-amber-950/20"
  },
  [OperatingMode.FirstWin]: {
    border: "border-green-500/30 hover:border-green-500/50",
    glow: "shadow-green-950/20"
  },
  [OperatingMode.PressAll]: {
    border: "border-sky-500/30 hover:border-sky-500/50",
    glow: "shadow-sky-950/20"
  },
  [OperatingMode.ColorMatch]: {
    border: "border-pink-500/30 hover:border-pink-500/50",
    glow: "shadow-pink-950/20"
  },
  [OperatingMode.Simon]: {
    border: "border-violet-500/30 hover:border-violet-500/50",
    glow: "shadow-violet-950/20"
  },
  [OperatingMode.HotPotato]: {
    border: "border-orange-500/30 hover:border-orange-500/50",
    glow: "shadow-orange-950/20"
  },
  [OperatingMode.FastestFinger]: {
    border: "border-yellow-500/30 hover:border-yellow-500/50",
    glow: "shadow-yellow-950/20"
  },
  [OperatingMode.WhackMole]: {
    border: "border-emerald-500/30 hover:border-emerald-500/50",
    glow: "shadow-emerald-950/20"
  },
  [OperatingMode.Elimination]: {
    border: "border-red-500/30 hover:border-red-500/50",
    glow: "shadow-red-950/20"
  },
  [OperatingMode.GuessMovie]: {
    border: "border-rose-500/30 hover:border-rose-500/50",
    glow: "shadow-rose-950/20"
  },
  [OperatingMode.GuessPicture]: {
    border: "border-cyan-500/30 hover:border-cyan-500/50",
    glow: "shadow-cyan-950/20"
  },
};

export function RoundControlCenter({
  mode,
  boxes,
  t,
  language,
  onRoundActiveChange,
  onGameStateChange,
  onResetPressed,
}: RoundControlCenterProps) {
  const accent = MODE_ACCENT_STYLES[mode] || MODE_ACCENT_STYLES[OperatingMode.Simple];

  return (
    <section className={cn("mb-6 bg-zinc-900/30 border backdrop-blur-md rounded-3xl p-5 shadow-xl transition-all duration-300", accent.border, accent.glow)}>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
          {t("roundControl")}
        </span>
      </div>

      {boxes.length === 0 && mode !== OperatingMode.Simple && (
        <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center gap-2.5 text-xs text-amber-300 font-medium">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{t("connectDevicesToStart")}</span>
        </div>
      )}
      {mode === OperatingMode.Simple && (
        <SimpleControls
          boxes={boxes}
          t={t}
          onRoundActiveChange={onRoundActiveChange}
          onGameStateChange={onGameStateChange}
          onResetPressed={onResetPressed}
        />
      )}
      {mode === OperatingMode.FirstWin && (
        <FirstWinControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.PressAll && (
        <PressAllControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.ColorMatch && (
        <ColorMatchControls
          boxes={boxes}
          t={t}
          language={language}
          onRoundActiveChange={onRoundActiveChange}
          onGameStateChange={onGameStateChange}
        />
      )}
      {mode === OperatingMode.Simon && (
        <SimonControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.HotPotato && (
        <HotPotatoControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.FastestFinger && (
        <FastestFingerControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.WhackMole && (
        <WhackMoleControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.Elimination && (
        <EliminationControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
      )}
      {mode === OperatingMode.GuessMovie && (
        <GuessMovieControls
          boxes={boxes}
          t={t}
          language={language}
          onRoundActiveChange={onRoundActiveChange}
          onGameStateChange={onGameStateChange}
        />
      )}
      {mode === OperatingMode.GuessPicture && (
        <GuessPictureControls
          boxes={boxes}
          t={t}
          language={language}
          onRoundActiveChange={onRoundActiveChange}
          onGameStateChange={onGameStateChange}
        />
      )}
    </section>
  );
}
