import { useEffect } from "react";
import { Zap, RotateCcw } from "lucide-react";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";
import { Button } from "../../ui/button/button";
import { TranslateFn } from "../../../hooks/useI18n";

interface SimpleAdminControlsProps {
  boxes: ButtonBox[];
  t: TranslateFn;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  onResetPressed?: () => void;
}

export function SimpleAdminControls({
  boxes: _boxes,
  t,
  onRoundActiveChange,
  onGameStateChange,
  onResetPressed,
}: SimpleAdminControlsProps) {
  useEffect(() => {
    onRoundActiveChange?.(false);
  }, [onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus: RoundStatus.Active });
  }, [onGameStateChange]);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeSimple")}</h4>
        </div>
        <p className="text-xs text-zinc-400 font-sans leading-relaxed">
          {t("modeSimpleDesc")}
        </p>
      </div>

      {onResetPressed && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onResetPressed}
          className="min-h-11 shrink-0 flex items-center gap-1.5 rounded-xl border border-amber-500/30 hover:border-amber-500/60 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
          <span>{t("resetRound")}</span>
        </Button>
      )}
    </div>
  );
}

export { SimpleAdminControls as AdminControls };
