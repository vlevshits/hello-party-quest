import { ButtonBox, OperatingMode, GameStateSync } from "../modes/types";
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

interface RoundControlCenterProps {
  mode: OperatingMode;
  boxes: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function RoundControlCenter({
  mode,
  boxes,
  t,
  language,
  onRoundActiveChange,
  onGameStateChange,
}: RoundControlCenterProps) {
  return (
    <section className="mb-6 bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-3xl p-5 shadow-xl shadow-black/40 transition-all">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans">
          {t("roundControl")}
        </span>
      </div>
      {mode === OperatingMode.Simple && (
        <SimpleControls boxes={boxes} t={t} onRoundActiveChange={onRoundActiveChange} onGameStateChange={onGameStateChange} />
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
    </section>
  );
}
