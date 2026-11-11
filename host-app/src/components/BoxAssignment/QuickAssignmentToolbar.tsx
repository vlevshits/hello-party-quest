import { useState } from "react";
import { Zap, Radio, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { ButtonBox } from "../../modes/types";
import { TranslateFn } from "../../hooks/useI18n";

interface QuickAssignmentToolbarProps {
  teamManager: TeamManagerHook;
  boxes: ButtonBox[];
  t: TranslateFn;
}

export function QuickAssignmentToolbar({
  teamManager,
  boxes,
  t,
}: QuickAssignmentToolbarProps) {
  const {
    sessionTeams,
    boxAssignments,
    buzzToAssignTeamId,
    setBuzzToAssignTeamId,
    autoAssignBoxes,
    clearBoxAssignments,
  } = teamManager;

  const [selectedBuzzTeamId, setSelectedBuzzTeamId] = useState<string>(
    sessionTeams[0]?.id || ""
  );

  const assignedCount = boxes.filter((b) => !!boxAssignments[b.id]).length;
  const isAllAssigned = boxes.length > 0 && assignedCount === boxes.length;

  const activeBuzzTeam = sessionTeams.find((team) => team.id === buzzToAssignTeamId);

  const handleStartBuzzToAssign = () => {
    const targetId = selectedBuzzTeamId || sessionTeams[0]?.id;
    if (targetId) {
      setBuzzToAssignTeamId(targetId);
    }
  };

  const handleCancelBuzz = () => {
    setBuzzToAssignTeamId(null);
  };

  return (
    <div className="mb-4 bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-md rounded-2xl p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-lg transition-all duration-300">
      {/* Left: Title & Assignment Summary */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
          <Radio className="w-4 h-4 animate-pulse" />
        </div>
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-zinc-200 shrink-0">
              {t("quickAssignment")}
            </span>
            <Badge
              variant="outline"
              className={`text-[10px] py-0 px-2 font-mono shrink-0 ${isAllAssigned
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : assignedCount > 0
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                    : "bg-zinc-800 text-zinc-400 border-zinc-700"
                }`}
            >
              {t("assignedBoxesCount")}
              {assignedCount} / {boxes.length}
            </Badge>
          </div>
          <span className="text-[11px] text-zinc-400 truncate font-sans">
            {t("autoAssignDesc")}
          </span>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Buzz-to-Assign Active Mode Banner */}
        {buzzToAssignTeamId && activeBuzzTeam ? (
          <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 rounded-xl px-3 py-1 animate-pulse">
            <div
              className="w-3 h-3 rounded-full shrink-0 shadow-sm"
              style={{ backgroundColor: activeBuzzTeam.color }}
            />
            <span className="text-xs font-bold text-amber-300">
              {t("buzzToAssignActive")}{" "}
              <span className="text-white underline underline-offset-2">
                {activeBuzzTeam.name}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCancelBuzz}
              className="text-amber-400 hover:text-white rounded-xl ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          <>
            {/* Buzz-to-Assign Selector & Button */}
            {sessionTeams.length > 0 && (
              <div className="flex items-center gap-1.5 bg-zinc-950/60 p-1 rounded-xl border border-zinc-800">
                <select
                  value={selectedBuzzTeamId}
                  onChange={(e) => setSelectedBuzzTeamId(e.target.value)}
                  className="min-h-11 text-[11px] font-semibold bg-zinc-900 border-none text-zinc-200 rounded-xl px-2.5 focus:ring-1 focus:ring-sky-500 cursor-pointer min-w-[130px] max-w-[200px] truncate"
                >
                  {sessionTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleStartBuzzToAssign}
                  className="px-3 text-xs text-zinc-300 hover:text-amber-300 hover:bg-amber-500/10 rounded-xl font-semibold gap-1"
                  title={t("buzzToAssign")}
                >
                  <Radio className="w-3.5 h-3.5 text-amber-400" />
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
              className="px-3 text-xs font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 rounded-xl"
            >
              <Zap className="w-3.5 h-3.5 mr-1.5 text-sky-400" />
              {t("autoAssign")}
            </Button>

            {/* Clear Mappings */}
            {assignedCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearBoxAssignments}
                className="px-2.5 text-xs text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl"
                title={t("clearAssignments")}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                {t("clearAssignments")}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
