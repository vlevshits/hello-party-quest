import { useEffect } from "react";
import { CheckSquare, Play, RotateCcw, UserX } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync, BoxEventStatus } from "../../../modes/types";
import { usePressAllMode } from "../../../modes/pressAll";
import { Button } from "../../ui/button/button";
import { TranslateFn } from "../../../hooks/useI18n";

interface PressAllAdminControlsProps {
  boxes: ButtonBox[];
  t: TranslateFn;
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function PressAllAdminControls({
  boxes,
  t,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: PressAllAdminControlsProps) {
  const { roundStatus, timers, excludedBoxIds, excludeBoxFromRound, startRound, resetRound } =
    usePressAllMode({ boxes, isMasterPaused });
  const activeBoxes = boxes.filter((b) => !excludedBoxIds.includes(b.id));
  const pressedCount = activeBoxes.filter(
    (b) =>
      b.isLocked ||
      b.lastEvent === BoxEventStatus.Pressed ||
      (timers[b.id] !== undefined && timers[b.id] > 0)
  ).length;
  const isActive = roundStatus === RoundStatus.Active;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus, timers, excludedBoxIds });
  }, [roundStatus, timers, excludedBoxIds, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-sky-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modePressAll")}</h4>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {roundStatus === RoundStatus.Idle && (
          <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        )}
        {roundStatus === RoundStatus.Active && (
          <div className="flex-1 p-3 bg-sky-950/20 border border-sky-500/30 rounded-xl text-xs text-sky-400 font-mono text-center animate-pulse">
            {t("waitingAllPresses")} ({pressedCount}/{activeBoxes.length})
          </div>
        )}
        {roundStatus === RoundStatus.AllPressed && (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>

      {isActive && boxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-zinc-950/60 rounded-xl border border-zinc-800/80">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mr-1">
            {t("buttons")}:
          </span>
          {boxes.map((box) => {
            const isExcluded = excludedBoxIds.includes(box.id);
            const isPressed =
              box.isLocked ||
              box.lastEvent === BoxEventStatus.Pressed ||
              (timers[box.id] !== undefined && timers[box.id] > 0);

            return (
              <div
                key={box.id}
                className={`flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl border text-xs font-mono transition-all ${isExcluded
                    ? "border-zinc-800 bg-zinc-900/40 text-zinc-500 line-through"
                    : isPressed
                      ? "border-emerald-500/50 bg-emerald-950/30 text-emerald-300"
                      : "border-sky-500/40 bg-sky-950/20 text-sky-300 animate-pulse"
                  }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: box.color || "#38bdf8" }}
                />
                <span>#{box.id}</span>
                {!isPressed && !isExcluded && (
                  <button
                    type="button"
                    onClick={() => excludeBoxFromRound(box.id)}
                    title={t("excludeFromRound")}
                    className="ml-1 min-h-9 min-w-9 flex items-center justify-center text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { PressAllAdminControls as AdminControls };
