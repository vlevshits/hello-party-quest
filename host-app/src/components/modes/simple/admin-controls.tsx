import { useEffect } from "react";
import { Zap } from "lucide-react";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";

interface SimpleAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function SimpleAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: SimpleAdminControlsProps) {
  useEffect(() => {
    onRoundActiveChange?.(false);
  }, [onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus: RoundStatus.Active });
  }, [onGameStateChange]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Zap className="w-5 h-5 text-amber-400" />
        <h4 className="text-sm font-bold text-zinc-200">{t("modeSimple")}</h4>
      </div>
      <p className="text-xs text-zinc-400 font-sans leading-relaxed">
        {t("modeSimpleDesc")}
      </p>
      <div className="text-[11px] font-mono text-zinc-400 bg-zinc-950/60 rounded-xl p-3 border border-zinc-800/80 flex items-center justify-between">
        <span>{t("activeNodes")}</span>
        <span className="text-amber-400 font-bold px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20">{boxes.length}</span>
      </div>
    </div>
  );
}

export { SimpleAdminControls as AdminControls };
