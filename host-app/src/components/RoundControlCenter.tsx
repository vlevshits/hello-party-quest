import { ButtonBox, OperatingMode } from "../modes/types";
import { AdminControls as SimpleControls } from "./modes/simple/admin-controls";
import { AdminControls as FirstWinControls } from "./modes/firstWin/admin-controls";
import { AdminControls as PressAllControls } from "./modes/pressAll/admin-controls";
import { AdminControls as ColorMatchControls } from "./modes/colorMatch/admin-controls";
import { AdminControls as SimonControls } from "./modes/simon/admin-controls";
import { AdminControls as HotPotatoControls } from "./modes/hotPotato/admin-controls";
import { AdminControls as FastestFingerControls } from "./modes/fastestFinger/admin-controls";
import { AdminControls as WhackMoleControls } from "./modes/whackMole/admin-controls";
import { AdminControls as EliminationControls } from "./modes/elimination/admin-controls";

interface RoundControlCenterProps {
  mode: OperatingMode;
  boxes: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
}

export function RoundControlCenter({ mode, boxes, t, language }: RoundControlCenterProps) {
  return (
    <section className="mb-6 bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-2xl p-5">
      {mode === OperatingMode.Simple && <SimpleControls boxes={boxes} t={t} />}
      {mode === OperatingMode.FirstWin && <FirstWinControls t={t} />}
      {mode === OperatingMode.PressAll && <PressAllControls boxes={boxes} t={t} />}
      {mode === OperatingMode.ColorMatch && (
        <ColorMatchControls boxes={boxes} t={t} language={language} />
      )}
      {mode === OperatingMode.Simon && <SimonControls boxes={boxes} t={t} />}
      {mode === OperatingMode.HotPotato && <HotPotatoControls t={t} />}
      {mode === OperatingMode.FastestFinger && <FastestFingerControls boxes={boxes} t={t} />}
      {mode === OperatingMode.WhackMole && <WhackMoleControls boxes={boxes} t={t} />}
      {mode === OperatingMode.Elimination && <EliminationControls boxes={boxes} t={t} />}
    </section>
  );
}
