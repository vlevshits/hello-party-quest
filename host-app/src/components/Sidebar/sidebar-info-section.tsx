import { MonospaceReadout } from "../ui/display/monospace-readout";
import { TranslateFn } from "../../hooks/useI18n";

interface SidebarInfoSectionProps {
  t: TranslateFn;
}

export function SidebarInfoSection({ t }: SidebarInfoSectionProps) {
  return (
    <div className="flex flex-col gap-2.5 text-xs text-zinc-400">
      <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
        {t("ecosystemPins")}
      </span>
      <div className="bg-zinc-950/40 rounded-xl p-3 border border-zinc-800/60 flex flex-col gap-2 font-mono text-[11px] shadow-inner">
        <div className="flex justify-between items-center">
          <span className="text-zinc-500">{t("onboardLed")}</span>
          <MonospaceReadout value="GPIO 8" variant="sky" size="sm" />
        </div>
        <div className="flex justify-between items-center">
          <span className="text-zinc-500">{t("bootButtonLabel")}</span>
          <MonospaceReadout value="GPIO 9" variant="sky" size="sm" />
        </div>
        <div className="flex justify-between items-center">
          <span className="text-zinc-500">{t("receiverMacLabel")}</span>
          <MonospaceReadout value="DE:AD:BE..." variant="zinc" size="sm" />
        </div>
      </div>
    </div>
  );
}
