import { Trophy } from "lucide-react";
import { useT } from "@/contexts/I18nContext";
import { useFirstWinMode } from "@/modes/firstWin";
import { ButtonBox, GameStateSync, RoundStatus } from "@/modes/types";
import { ModeHeader, RoundActions, useModeBridge } from "../shared";

interface FirstWinAdminControlsProps {
  boxes?: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function FirstWinAdminControls({
  boxes = [],
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: FirstWinAdminControlsProps) {
  const t = useT();
  const { roundStatus, winnerId, timers, startRound, resetRound } = useFirstWinMode({
    boxes,
    isMasterPaused,
  });
  const isActive = roundStatus === RoundStatus.Active || roundStatus === RoundStatus.Checking;

  useModeBridge({
    isRoundActive: isActive,
    sync: { common: { roundStatus, winnerId, timers } },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <div className="flex flex-col gap-4">
      <ModeHeader icon={<Trophy />} title={t("modeFirstWin")} tone="green" />
      <RoundActions
        status={roundStatus}
        onStart={startRound}
        onReset={resetRound}
        activeLabel={t("waitingFirstPress")}
        disabled={boxes.length === 0}
        tone="green"
      />
    </div>
  );
}

export { FirstWinAdminControls as AdminControls };
