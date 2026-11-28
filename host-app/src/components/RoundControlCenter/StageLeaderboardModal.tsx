import { Trophy, Medal, CheckCircle2, RotateCcw } from "lucide-react";
import {
  ModalShell,
  Badge,
  Button,
} from "@/components/ui";
import { ScoringMode, ModalId } from "../../types/enums";
import { useT } from "../../contexts/I18nContext";
import { useShellUiActions, useShellUiState } from "../../contexts/ShellUiContext";
import { useTeamsActions, useTeamsState } from "../../contexts/TeamsContext";

interface StageLeaderboardModalProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function StageLeaderboardModal({
  isOpen: isOpenProp,
  onClose: onCloseProp,
}: StageLeaderboardModalProps) {
  const t = useT();
  const { openModal } = useShellUiState();
  const { closeModal } = useShellUiActions();
  const isOpen = isOpenProp ?? openModal === ModalId.Leaderboard;
  const onClose = onCloseProp ?? closeModal;
  const {
    sessionTeams,
    stageLeaderboard,
    scoringMode,
    recordedStageTeamIds,
    stagePointsFinalized,
  } = useTeamsState();
  const {
    finalizeStageRankings,
    clearStageResults,
  } = useTeamsActions();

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
    <ModalShell
      open={isOpen}
      onClose={onClose}
      closeLabel={t("close")}
      icon={<Trophy className="w-5 h-5" />}
      tone="amber"
      size="md"
      title={t("stageLeaderboardTitle")}
      titleBadge={
        <>
          <Badge
            variant="outline"
            className={`text-[10px] py-0 px-2 font-mono ${scoringMode === ScoringMode.GrandPrixTiers
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                : "bg-secondary text-muted-foreground border-border"
              }`}
          >
            {scoringMode === ScoringMode.GrandPrixTiers
              ? t("grandPrixTiersShort")
              : t("scoringModeRaw")}
          </Badge>
          {stagePointsFinalized && (
            <Badge
              variant="outline"
              className="text-[10px] py-0 px-2 font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
            >
              {t("stagePointsAwarded")}
            </Badge>
          )}
        </>
      }
      description={
        scoringMode === ScoringMode.GrandPrixTiers
          ? t("grandPrixTiersInfo")
          : t("totalTournamentScore")
      }
    >

        <div className="mt-4 space-y-2 max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
          {sortedEntries.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-xs font-sans">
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
                        ? "bg-secondary/70 dark:bg-zinc-800/40 border-border"
                        : isThird
                          ? "bg-amber-500/5 dark:bg-amber-900/10 border-amber-500/30 dark:border-amber-800/40"
                          : "bg-muted/40 dark:bg-zinc-900/30 border-border/60"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0">
                      {isFirst ? (
                        <Medal className="w-5 h-5 text-amber-500 dark:text-amber-400" />
                      ) : isSecond ? (
                        <Medal className="w-5 h-5 text-zinc-500 dark:text-zinc-300" />
                      ) : isThird ? (
                        <Medal className="w-5 h-5 text-amber-600" />
                      ) : (
                        <span className="text-muted-foreground">#{idx + 1}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/30 shrink-0 shadow-sm"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="font-bold text-sm text-foreground truncate">
                        {entry.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 ml-3">
                    {entry.stageMetric !== "—" && (
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-muted-foreground font-mono uppercase">
                          {t("stageResult")}
                        </span>
                        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {entry.stageMetric}
                          {entry.stageScore > 0 ? ` (+${entry.stageScore})` : ""}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col items-end min-w-[60px]">
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">
                        {t("score")}
                      </span>
                      <span className="font-mono font-extrabold text-base text-sky-700 dark:text-sky-400">
                        {entry.totalScore}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/80 mt-2">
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
                className="text-xs text-muted-foreground hover:text-foreground rounded-xl gap-1.5"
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
            className="px-4 text-xs text-muted-foreground hover:text-foreground rounded-xl"
          >
            {t("close")}
          </Button>
        </div>
    </ModalShell>
  );
}
