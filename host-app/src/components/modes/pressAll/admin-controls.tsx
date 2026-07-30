import { ListTodo, Play, RotateCcw } from "lucide-react";
import { ButtonBox, RoundStatus } from "../../../hooks/useSerialHub";
import { Button } from "../../ui/button/button";
import { Progress } from "../../ui/display/progress";
import { StatusBadge } from "../../ui/display/status-badge";

interface PressAllAdminControlsProps {
  roundStatus: RoundStatus;
  boxes: ButtonBox[];
  startRound: () => void;
  resetRound: () => void;
  t: (key: any) => string;
}

export function PressAllAdminControls({
  roundStatus,
  boxes,
  startRound,
  resetRound,
  t,
}: PressAllAdminControlsProps) {
  const pressedCount = boxes.filter(
    (b) => b.lastEvent === "PRESSED" || b.lastEvent === "SUCCESS"
  ).length;
  const totalCount = boxes.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListTodo className="w-5 h-5 text-sky-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modePressAll")}</h4>
        </div>
        <StatusBadge
          variant={roundStatus === RoundStatus.Finished ? "success" : roundStatus === RoundStatus.Active ? "info" : "neutral"}
          label={
            roundStatus === RoundStatus.Finished
              ? t("statusFinished")
              : roundStatus === RoundStatus.Active
              ? t("statusActive")
              : t("statusIdle")
          }
        />
      </div>

      <Progress
        value={pressedCount}
        max={totalCount || 1}
        label={t("progress")}
        subLabel={`${pressedCount} / ${totalCount}`}
        variant="sky"
      />

      <div className="flex items-center gap-3">
        {roundStatus === RoundStatus.Idle && (
          <Button variant="primary" onClick={startRound} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        )}
        {(roundStatus === RoundStatus.Active || roundStatus === RoundStatus.Finished) && (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { PressAllAdminControls as AdminControls };
