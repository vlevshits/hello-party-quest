import { useState } from "react";
import { Trash2, Check, X } from "lucide-react";
import { GlassCardHeader } from "../ui/card/glass-card";
import { StatusBadge } from "../ui/display/status-badge";
import { Button } from "../ui/button/button";

interface DeviceCardHeaderProps {
  displayName: string;
  boxId: number;
  isWinner: boolean;
  isSuccess: boolean;
  assignedColor?: string;
  onUnregister: (boxId: number) => void;
  t: (key: any) => string;
}

export function DeviceCardHeader({
  displayName,
  boxId,
  isWinner,
  isSuccess,
  assignedColor,
  onUnregister,
  t,
}: DeviceCardHeaderProps) {
  const [showConfirm, setShowConfirm] = useState(false);

  return (
    <GlassCardHeader>
      <div className="flex flex-col gap-1 flex-1 min-w-0 pr-2">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-zinc-200 text-sm truncate" title={displayName}>
            {displayName}
          </h3>
          {assignedColor && (
            <div
              className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0 shadow-sm animate-in zoom-in duration-200"
              style={{ backgroundColor: assignedColor, boxShadow: `0 0 8px ${assignedColor}` }}
              title={`Round Color: ${assignedColor}`}
            />
          )}
        </div>
        <span className="font-mono text-[10px] text-zinc-500">
          {t("boxHardwareId")}{boxId}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isWinner && <StatusBadge variant="winner" label={t("winnerLabel")} pulse />}
        {isSuccess && <StatusBadge variant="success" label={t("statusSuccess")} />}

        {showConfirm ? (
          <div className="flex items-center gap-1 bg-red-950/30 border border-red-900/40 rounded-xl p-1 animate-in fade-in duration-200">
            <Button
              variant="danger"
              size="xs"
              onClick={() => {
                onUnregister(boxId);
                setShowConfirm(false);
              }}
              title="Confirm"
            >
              <Check className="w-3 h-3" />
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => setShowConfirm(false)}
              title="Cancel"
            >
              <X className="w-3 h-3" />
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="p-1 rounded hover:bg-red-950/40 hover:text-red-400 text-zinc-500 hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
            title={t("deleteDevice")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </GlassCardHeader>
  );
}
