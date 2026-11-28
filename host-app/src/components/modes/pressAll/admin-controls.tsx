import { CheckSquare, UserX } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { usePressAllMode } from "@/modes/pressAll";
import { BoxEventStatus, ButtonBox, GameStateSync, RoundStatus } from "@/modes/types";
import { ModeHeader, RoundActions, useModeBridge } from "../shared";

interface PressAllAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function PressAllAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: PressAllAdminControlsProps) {
  const t = useT();
  const { roundStatus, timers, excludedBoxIds, excludeBoxFromRound, startRound, resetRound } =
    usePressAllMode({ boxes, isMasterPaused });
  const activeBoxes = boxes.filter((b) => !excludedBoxIds.includes(b.id));
  const pressedCount = activeBoxes.filter(
    (b) =>
      b.isLocked ||
      b.lastEvent === BoxEventStatus.Pressed ||
      (timers[b.id] ?? 0) > 0
  ).length;
  const isActive = roundStatus === RoundStatus.Active;

  useModeBridge({
    isRoundActive: isActive,
    sync: { common: { roundStatus, timers }, pressAll: { excludedBoxIds } },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <div className="flex flex-col gap-4">
      <ModeHeader icon={<CheckSquare />} title={t("modePressAll")} tone="sky" />
      <RoundActions
        status={roundStatus}
        onStart={startRound}
        onReset={resetRound}
        activeLabel={`${t("waitingAllPresses")} (${pressedCount}/${activeBoxes.length})`}
        disabled={boxes.length === 0}
        tone="sky"
      />

      {isActive && boxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-muted/50 dark:bg-zinc-950/60 rounded-xl border border-border/80">
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mr-1">
            {t("buttons")}:
          </span>
          {boxes.map((box) => {
            const isExcluded = excludedBoxIds.includes(box.id);
            const isPressed =
              box.isLocked ||
              box.lastEvent === BoxEventStatus.Pressed ||
              (timers[box.id] ?? 0) > 0;

            return (
              <div
                key={box.id}
                className={`flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl border text-xs font-mono transition-all ${
                  isExcluded
                    ? "border-border bg-muted/60 text-muted-foreground line-through"
                    : isPressed
                      ? "border-emerald-500/50 bg-emerald-500/10 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                      : "border-sky-500/40 bg-sky-500/10 dark:bg-sky-950/20 text-sky-700 dark:text-sky-300 animate-pulse"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: box.color || "#38bdf8" }}
                />
                <span>#{box.id}</span>
                {!isPressed && !isExcluded && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => excludeBoxFromRound(box.id)}
                    title={t("excludeFromRound")}
                    className="ml-1 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-accent rounded-lg"
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </Button>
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
