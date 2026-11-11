import { Zap, PanelLeftClose } from "lucide-react";
import { TranslateFn } from "../../hooks/useI18n";

interface SidebarHeaderProps {
  t: TranslateFn;
  onCloseSidebar?: () => void;
}

export function SidebarHeader({ t, onCloseSidebar }: SidebarHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-zinc-900/90 border border-zinc-700/80 flex items-center justify-center shadow-md shadow-black/40 relative overflow-hidden group shrink-0">
          <div className="absolute inset-0 bg-amber-500/10 blur-sm opacity-50 group-hover:opacity-100 transition-opacity" />
          <Zap className="w-4 h-4 text-amber-400 relative z-10" />
        </div>
        <div className="min-w-0">
          <h1 className="font-black text-[11px] tracking-tight text-zinc-100 font-sans whitespace-nowrap">
            {t("questHub")}
          </h1>
          <p className="text-[10px] text-zinc-500 font-mono tracking-tight whitespace-nowrap">
            {t("logoSub")}
          </p>
        </div>
      </div>

      {onCloseSidebar && (
        <button
          type="button"
          onClick={onCloseSidebar}
          className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shrink-0"
          title={t("toggleSidebar")}
        >
          <PanelLeftClose className="w-4 h-4 text-zinc-400 hover:text-amber-400" />
        </button>
      )}
    </div>
  );
}
