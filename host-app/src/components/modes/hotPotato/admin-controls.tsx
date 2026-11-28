import { Flame } from "lucide-react";
import { MonospaceReadout } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { useHotPotatoMode } from "@/modes/hotPotato";
import { ButtonBox, GameStateSync, RoundStatus } from "@/modes/types";
import { ModeHeader, RoundActions, useModeBridge } from "../shared";

interface HotPotatoAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function HotPotatoAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: HotPotatoAdminControlsProps) {
  const t = useT();
  const { roundStatus, hotBoxId, winnerId, roundResult, startRound, resetRound } = useHotPotatoMode(
    { boxes, isMasterPaused }
  );
  const isRunning = roundStatus === RoundStatus.Active;

  useModeBridge({
    isRoundActive: isRunning,
    sync: {
      common: { roundStatus, winnerId, roundResult },
      hotPotato: { hotBoxId },
    },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <div className="flex flex-col gap-4">
      <ModeHeader
        icon={<Flame className="animate-pulse" />}
        title={t("modeHotPotato")}
        tone="orange"
      />

      {hotBoxId !== null && (
        <div className="p-3 bg-orange-500/10 dark:bg-orange-950/20 border border-orange-500/30 rounded-xl flex items-center justify-between">
          <span className="text-xs text-muted-foreground font-sans">{t("hotBoxHolder")}</span>
          <MonospaceReadout value={`Box #${hotBoxId}`} variant="orange" size="md" />
        </div>
      )}

      <RoundActions
        status={roundStatus}
        onStart={startRound}
        onReset={resetRound}
        disabled={boxes.length === 0}
      />
    </div>
  );
}

export { HotPotatoAdminControls as AdminControls };
