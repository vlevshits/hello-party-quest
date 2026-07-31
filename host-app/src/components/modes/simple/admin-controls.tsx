import { useEffect } from "react";
import { Zap } from "lucide-react";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";

interface SimpleAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function SimpleAdminControls({ boxes: _boxes, t, onRoundActiveChange, onGameStateChange }: SimpleAdminControlsProps) {
  useEffect(() => {
    onRoundActiveChange?.(false);
  }, [onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus: RoundStatus.Active });
  }, [onGameStateChange]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Zap className="w-5 h-5 text-amber-400" />
        <h4 className="text-sm font-bold text-zinc-200">{t("modeSimple")}</h4>
      </div>
      <p className="text-xs text-zinc-400 font-sans leading-relaxed">
        {t("modeSimpleDesc")}
      </p>
    </div>
  );
}

export { SimpleAdminControls as AdminControls };
