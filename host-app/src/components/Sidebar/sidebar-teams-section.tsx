import { Users, User, Settings, FolderOpen, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GameFormat } from "../../types/enums";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { Language } from "../../hooks/useI18n";

interface SidebarTeamsSectionProps {
  teamManager: TeamManagerHook;
  onOpenTeamManager: () => void;
  language?: Language;
  t: (key: any) => string;
}

function formatTeamCount(count: number, t: (k: any) => string, lang: Language = "ru"): string {
  if (lang === "ru") {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} ${t("teamCount_1")}`;
    if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return `${count} ${t("teamCount_2_4")}`;
    return `${count} ${t("teamCount_5")}`;
  }
  return `${count} ${count === 1 ? t("teamCount_1") : t("teamCount_2_4")}`;
}

export function SidebarTeamsSection({
  teamManager,
  onOpenTeamManager,
  language = "ru",
  t,
}: SidebarTeamsSectionProps) {
  const {
    gameFormat,
    setGameFormat,
    rosterTemplates,
    activeTemplateId,
    loadRosterTemplate,
    sessionTeams,
  } = teamManager;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-sky-400" />
          {t("teamsTitle")}
        </span>
        <Badge
          variant="outline"
          className="text-[10px] py-0.5 px-2 font-mono bg-zinc-900/90 border-zinc-800 text-sky-400 font-semibold shadow-sm"
        >
          {formatTeamCount(sessionTeams.length, t, language)}
        </Badge>
      </div>

      <div className="bg-card/40 rounded-2xl p-3 border border-border/80 flex flex-col gap-3 backdrop-blur-sm shadow-md">
        {/* Format Selector: Team vs Solo */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] text-muted-foreground font-mono">
            {t("gameFormat")}
          </span>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-950/80 rounded-xl border border-zinc-850">
            <button
              type="button"
              onClick={() => setGameFormat(GameFormat.Team)}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                gameFormat === GameFormat.Team
                  ? "bg-sky-500/15 text-sky-300 border border-sky-500/40 shadow-sm"
                  : "text-muted-foreground hover:text-zinc-200 border border-transparent"
              }`}
              title={t("teamDesc")}
            >
              <Users className="w-3.5 h-3.5 shrink-0 text-sky-400" />
              <span>{t("teamFormat")}</span>
            </button>

            <button
              type="button"
              onClick={() => setGameFormat(GameFormat.Solo)}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                gameFormat === GameFormat.Solo
                  ? "bg-amber-500/15 text-amber-300 border border-amber-500/40 shadow-sm"
                  : "text-muted-foreground hover:text-zinc-200 border border-transparent"
              }`}
              title={t("soloDesc")}
            >
              <User className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span>{t("soloFormat")}</span>
            </button>
          </div>
        </div>

        {/* Quick Template Selector */}
        {rosterTemplates.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                <FolderOpen className="w-3 h-3 text-amber-400" />
                {t("loadPreset")}
              </span>
            </div>

            <select
              value={activeTemplateId || ""}
              onChange={(e) => {
                if (e.target.value) {
                  loadRosterTemplate(e.target.value);
                }
              }}
              className="h-8 text-xs font-semibold bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-xl px-2.5 focus:ring-1 focus:ring-sky-500 cursor-pointer w-full truncate"
            >
              {rosterTemplates.map((template) => {
                const hasCountInName = template.name.includes("(") && template.name.includes(")");
                const label = hasCountInName
                  ? template.name
                  : `${template.name} (${template.teams.length})`;
                return (
                  <option key={template.id} value={template.id}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
        )}

        {/* Manage Teams Launcher Button */}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onOpenTeamManager}
          className="w-full justify-between text-xs font-semibold gap-2 border-border/80 hover:text-sky-300 rounded-xl h-9 bg-zinc-900/80 hover:bg-zinc-800/80"
        >
          <span className="flex items-center gap-1.5">
            <Settings className="w-3.5 h-3.5 text-sky-400" />
            {t("configureTeams")}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
        </Button>
      </div>
    </div>
  );
}
