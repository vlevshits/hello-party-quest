import { Tag, RefreshCw, Users, User } from "lucide-react";
import { Button } from "../ui/button/button";
import { NamingMode } from "../../types/enums";

interface SidebarNamingSectionProps {
  namingMode: NamingMode;
  onNamingModeChange: (mode: NamingMode) => void;
  onRegenerateNames: () => void;
  hasBoxes: boolean;
  t: (key: any) => string;
}

export function SidebarNamingSection({
  namingMode,
  onNamingModeChange,
  onRegenerateNames,
  hasBoxes,
  t
}: SidebarNamingSectionProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-sky-400" />
          {t("buttonNaming")}
        </span>
      </div>

      <div className="bg-zinc-950/40 rounded-2xl p-3 border border-zinc-800/80 flex flex-col gap-3">
        {/* Format Selector: Team vs Single */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] text-zinc-500 font-mono">
            {t("gameFormat")}
          </span>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-900/80 rounded-xl border border-zinc-800/80">
            <button
              type="button"
              onClick={() => onNamingModeChange(NamingMode.Team)}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                namingMode === NamingMode.Team
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50"
              }`}
              title={t("teamGameDesc")}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>{t("teamGame")}</span>
            </button>

            <button
              type="button"
              onClick={() => onNamingModeChange(NamingMode.Single)}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                namingMode === NamingMode.Single
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50"
              }`}
              title={t("singleGameDesc")}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>{t("singleGame")}</span>
            </button>
          </div>
        </div>

        {/* Regenerate Names Button */}
        <Button
          variant="secondary"
          size="sm"
          onClick={onRegenerateNames}
          disabled={!hasBoxes}
          className="w-full justify-center text-xs font-semibold gap-2 border-zinc-800 hover:border-sky-500/40 hover:text-sky-300 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className="w-3.5 h-3.5 text-zinc-400 group-hover:rotate-180 transition-transform duration-500" />
          <span>{t("regenerateNames")}</span>
        </Button>
      </div>
    </div>
  );
}
