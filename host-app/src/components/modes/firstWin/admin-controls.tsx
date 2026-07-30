import { useEffect } from "react";
import { Trophy, Play, RotateCcw } from "lucide-react";
import { useFirstWinMode } from "../../../modes/firstWin";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import { RoundStatus } from "../../../modes/types";

interface FirstWinAdminControlsProps {
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
}

export function FirstWinAdminControls({ t, onRoundActiveChange }: FirstWinAdminControlsProps) {
  const { roundStatus, winnerId, startRound, resetRound } = useFirstWinMode();
  const isActive = roundStatus === RoundStatus.Active || roundStatus === RoundStatus.Checking;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-green-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeFirstWin")}</h4>
        </div>
        <StatusBadge
          variant={
            roundStatus === RoundStatus.Checking
              ? "winner"
              : roundStatus === RoundStatus.Active
              ? "info"
              : "neutral"
          }
          pulse={roundStatus === RoundStatus.Active}
          label={
            roundStatus === RoundStatus.Checking
              ? `${t("winnerLabel")} #${winnerId}`
              : roundStatus === RoundStatus.Active
              ? t("statusActive")
              : t("statusIdle")
          }
        />
      </div>

      <div className="flex items-center gap-3">
        {roundStatus === RoundStatus.Idle && (
          <Button variant="primary" onClick={startRound} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        )}
        {roundStatus === RoundStatus.Active && (
          <div className="flex-1 p-3 bg-green-950/20 border border-green-500/30 rounded-xl text-xs text-green-400 font-mono text-center animate-pulse">
            {t("waitingFirstPress")}
          </div>
        )}
        {roundStatus === RoundStatus.Checking && (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { FirstWinAdminControls as AdminControls };
