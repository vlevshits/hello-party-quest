import { Zap } from "lucide-react";
import { ButtonBox } from "../../../hooks/useSerialHub";

interface SimpleAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
}

export function SimpleAdminControls({ boxes, t }: SimpleAdminControlsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Zap className="w-5 h-5 text-amber-400" />
        <h4 className="text-sm font-bold text-zinc-200">{t("modeSimple")}</h4>
      </div>
      <p className="text-xs text-zinc-400 font-sans leading-relaxed">
        {t("modeSimpleDesc")}
      </p>
      <div className="text-[11px] font-mono text-zinc-500 bg-zinc-950/60 rounded-xl p-3 border border-zinc-800/80">
        {t("activeNodes")}: <span className="text-amber-400 font-bold">{boxes.length}</span>
      </div>
    </div>
  );
}

export { SimpleAdminControls as AdminControls };
