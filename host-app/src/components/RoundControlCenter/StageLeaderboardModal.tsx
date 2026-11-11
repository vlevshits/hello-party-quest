import { Trophy, Medal, CheckCircle2, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { ScoringMode } from "../../types/enums";
import { TranslateFn } from "../../hooks/useI18n";

interface StageLeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamManager: TeamManagerHook;
  t: TranslateFn;
}

export function StageLeaderboardModal({
  isOpen,
  onClose,
  teamManager,
  t,
}: StageLeaderboardModalProps) {
  const {
    sessionTeams,
    stageLeaderboard,
    scoringMode,
    recordedStageTeamIds,
    stagePointsFinalized,
    finalizeStageRankings,
    clearStageResults,
  } = teamManager;

  const sortedEntries = [...sessionTeams]
    .map((team) => {
      const stageEntry = stageLeaderboard.find((e) => e.teamId === team.id);
      return {
        teamId: team.id,
        name: team.name,
        color: team.color,
        stageMetric: stageEntry?.primaryMetric || "—",
        stageScore: stageEntry?.stageScore || 0,
        grandPrixPoints: stageEntry?.grandPrixPoints,
        totalScore: team.score,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl bg-zinc-950/95 border-zinc-800/80 backdrop-blur-2xl text-zinc-100 rounded-3xl p-6 shadow-2xl">
        <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <DialogTitle className="text-lg font-bold tracking-tight">
                  {t("stageLeaderboardTitle")}
                </DialogTitle>
                <Badge
                  variant="outline"
                  className={`text-[10px] py-0 px-2 font-mono ${scoringMode === ScoringMode.GrandPrixTiers
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-zinc-900 text-zinc-400 border-zinc-700"
                    }`}
                >
                  {scoringMode === ScoringMode.GrandPrixTiers
                    ? t("grandPrixTiersShort")
                    : t("scoringModeRaw")}
                </Badge>
                {stagePointsFinalized && (
                  <Badge
                    variant="outline"
                    className="text-[10px] py-0 px-2 font-mono bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  >
                    {t("stagePointsAwarded")}
                  </Badge>
                )}
              </div>
              <DialogDescription className="text-xs text-zinc-400 mt-0.5">
                {scoringMode === ScoringMode.GrandPrixTiers
                  ? t("grandPrixTiersInfo")
                  : t("totalTournamentScore")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="mt-4 space-y-2 max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
          {sortedEntries.length === 0 ? (
            <div className="text-center py-10 text-zinc-500 text-xs font-sans">
              {t("noBoxesRegistered")}
            </div>
          ) : (
            sortedEntries.map((entry, idx) => {
              const isFirst = idx === 0 && entry.totalScore > 0;
              const isSecond = idx === 1 && entry.totalScore > 0;
              const isThird = idx === 2 && entry.totalScore > 0;

              return (
                <div
                  key={entry.teamId}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${isFirst
                      ? "bg-amber-500/10 border-amber-500/40 shadow-md"
                      : isSecond
                        ? "bg-zinc-800/40 border-zinc-700/60"
                        : isThird
                          ? "bg-amber-900/10 border-amber-800/40"
                          : "bg-zinc-900/30 border-zinc-800/60"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0">
                      {isFirst ? (
                        <Medal className="w-5 h-5 text-amber-400" />
                      ) : isSecond ? (
                        <Medal className="w-5 h-5 text-zinc-300" />
                      ) : isThird ? (
                        <Medal className="w-5 h-5 text-amber-600" />
                      ) : (
                        <span className="text-zinc-500">#{idx + 1}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0 shadow-sm"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="font-bold text-sm text-zinc-200 truncate">
                        {entry.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 ml-3">
                    {entry.stageMetric !== "—" && (
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-zinc-500 font-mono uppercase">
                          {t("stageResult")}
                        </span>
                        <span className="font-mono text-xs font-semibold text-emerald-400">
                          {entry.stageMetric}
                          {entry.stageScore > 0 ? ` (+${entry.stageScore})` : ""}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col items-end min-w-[60px]">
                      <span className="text-[10px] text-zinc-500 font-mono uppercase">
                        {t("score")}
                      </span>
                      <span className="font-mono font-extrabold text-base text-sky-400">
                        {entry.totalScore}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800/80 mt-2">
          <div className="flex items-center gap-2">
            {recordedStageTeamIds.length > 0 && !stagePointsFinalized && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={finalizeStageRankings}
                className="bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{t("finalizeStagePoints")}</span>
              </Button>
            )}
            {stageLeaderboard.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearStageResults}
                className="text-xs text-zinc-400 hover:text-zinc-200 rounded-xl gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t("clearStageResults")}</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="px-4 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
          >
            {t("close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
