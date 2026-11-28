import { useState } from "react";
import { Zap, Radio, Trash2, X } from "lucide-react";
import { Button, Badge, Select } from "@/components/ui";
import { ButtonBox } from "../../modes/types";
import { useT } from "../../contexts/I18nContext";
import { useTeamsActions, useTeamsState } from "../../contexts/TeamsContext";

interface QuickAssignmentToolbarProps {
  boxes: ButtonBox[];
}

export function QuickAssignmentToolbar({
  boxes,
}: QuickAssignmentToolbarProps) {
  const t = useT();
  const {
    sessionTeams,
    boxAssignments,
    buzzToAssignTeamId,
  } = useTeamsState();
  const {
    startBuzzToAssign,
    cancelBuzzToAssign,
    autoAssignBoxes,
    clearBoxAssignments,
  } = useTeamsActions();

  const [selectedBuzzTeamId, setSelectedBuzzTeamId] = useState<string>(
    sessionTeams[0]?.id || ""
  );

  const assignedCount = boxes.filter((b) => !!boxAssignments[b.id]).length;
  const isAllAssigned = boxes.length > 0 && assignedCount === boxes.length;

  const activeBuzzTeam = sessionTeams.find((team) => team.id === buzzToAssignTeamId);

  const handleStartBuzzToAssign = () => {
    const targetId = selectedBuzzTeamId || sessionTeams[0]?.id;
    if (targetId) {
      startBuzzToAssign(targetId);
    }
  };

  const handleCancelBuzz = () => {
    cancelBuzzToAssign();
  };

  return (
    <div className="mb-4 bg-card/80 dark:bg-zinc-900/40 border border-border/80 backdrop-blur-md rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 shadow-lg shadow-zinc-900/5 dark:shadow-lg transition-all duration-300">
      {/* Left: Title & Assignment Summary */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-700 dark:text-sky-400 shrink-0">
          <Radio className="w-4 h-4 animate-pulse" />
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-foreground shrink-0">
              {t("quickAssignment")}
            </span>
            <Badge
              variant="outline"
              className={`text-[10px] py-0 px-2 font-mono shrink-0 ${isAllAssigned
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                  : assignedCount > 0
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                    : "bg-secondary text-muted-foreground border-border"
                }`}
            >
              {t("assignedBoxesCount")}
              {assignedCount} / {boxes.length}
            </Badge>
          </div>
          <span className="text-[11px] leading-snug text-muted-foreground font-sans">
            {t("autoAssignDesc")}
          </span>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
        {/* Buzz-to-Assign Active Mode Banner */}
        {buzzToAssignTeamId && activeBuzzTeam ? (
          <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 rounded-xl px-3 py-1 animate-pulse">
            <div
              className="w-3 h-3 rounded-full shrink-0 shadow-sm"
              style={{ backgroundColor: activeBuzzTeam.color }}
            />
            <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
              {t("buzzToAssignActive")}{" "}
              <span className="text-foreground underline underline-offset-2">
                {activeBuzzTeam.name}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCancelBuzz}
              className="text-amber-700 dark:text-amber-400 hover:text-foreground rounded-xl ml-1"
              aria-label={t("cancel")}
              title={t("cancel")}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          <>
            {/* Buzz-to-Assign Segmented Selector & Button */}
            {sessionTeams.length > 0 && (
              <div className="inline-flex items-stretch rounded-xl border border-border bg-muted/50 dark:bg-zinc-950/70 overflow-hidden shrink-0">
                <Select
                  wrapperClassName="w-auto min-w-[140px] max-w-[210px]"
                  value={selectedBuzzTeamId}
                  onChange={(e) => setSelectedBuzzTeamId(e.target.value)}
                  aria-label={t("buzzToAssign")}
                  className="text-xs font-semibold bg-transparent border-0 border-r border-border rounded-none text-foreground pl-3 pr-8 focus:ring-inset"
                  options={sessionTeams.map((team) => ({
                    value: team.id,
                    label: team.name,
                  }))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleStartBuzzToAssign}
                  className="px-3.5 text-xs text-foreground hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-500/10 rounded-none font-semibold gap-1.5 shrink-0"
                  title={t("buzzToAssign")}
                >
                  <Radio className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{t("buzzToAssign")}</span>
                </Button>
              </div>
            )}

            {/* Auto-Assign 1:1 */}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => autoAssignBoxes(boxes)}
              disabled={boxes.length === 0 || sessionTeams.length === 0}
              className="px-3.5 text-xs font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 rounded-xl shrink-0"
            >
              <Zap className="w-3.5 h-3.5 mr-1.5 text-sky-700 dark:text-sky-400" />
              {t("autoAssign")}
            </Button>

            {/* Clear Mappings */}
            {assignedCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearBoxAssignments}
                className="px-3 text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 rounded-xl shrink-0"
                title={t("clearAssignments")}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                {t("clearAssignments")}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
