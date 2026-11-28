import { Zap, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { ButtonBox, GameStateSync, RoundStatus } from "@/modes/types";
import { ModeHeader, useModeBridge } from "../shared";

interface SimpleAdminControlsProps {
  boxes: ButtonBox[];
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  onResetPressed?: () => void;
}

export function SimpleAdminControls({
  boxes: _boxes,
  onRoundActiveChange,
  onGameStateChange,
  onResetPressed,
}: SimpleAdminControlsProps) {
  const t = useT();

  useModeBridge({
    isRoundActive: false,
    sync: { common: { roundStatus: RoundStatus.Active } },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <ModeHeader
      icon={<Zap />}
      title={t("modeSimple")}
      subtitle={t("modeSimpleDesc")}
      tone="amber"
      rightSlot={
        onResetPressed && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onResetPressed}
            className="min-h-11 shrink-0 border-amber-500/30 hover:border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{t("resetRound")}</span>
          </Button>
        )
      }
    />
  );
}

export { SimpleAdminControls as AdminControls };
