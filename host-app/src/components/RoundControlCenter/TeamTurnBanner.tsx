import { useEffect, useRef, useState, useCallback } from "react";
import { ChevronLeft, ChevronRight, Trophy, Users, Timer, X, CheckCircle2 } from "lucide-react";
import { Button, Badge, Switch, Select } from "@/components/ui";
import { RoundStatus } from "../../modes/types";
import { StorageKey } from "../../types/enums";
import { useT } from "../../contexts/I18nContext";
import { useTeamsActions, useTeamsState } from "../../contexts/TeamsContext";

interface TeamTurnBannerProps {
  onOpenLeaderboard: () => void;
  roundStatus?: RoundStatus;
  onResetRound?: () => void;
  hideAutoAdvance?: boolean;
  hideLeaderboardButton?: boolean;
}

export function TeamTurnBanner({
  onOpenLeaderboard,
  roundStatus,
  onResetRound,
  hideAutoAdvance = false,
  hideLeaderboardButton = false,
}: TeamTurnBannerProps) {
  const t = useT();
  const {
    sessionTeams,
    activeTeam,
    activeTeamTurnIndex,
    recordedStageTeamIds,
    stagePointsFinalized,
  } = useTeamsState();
  const {
    nextTeamTurn,
    prevTeamTurn,
    setTeamTurnIndex,
    finalizeStageRankings,
  } = useTeamsActions();

  const [autoAdvanceTurns, setAutoAdvanceTurnsState] = useState<boolean>(() => {
    return localStorage.getItem(StorageKey.AutoAdvanceTurns) === "true";
  });

  const setAutoAdvanceTurns = useCallback((val: boolean) => {
    setAutoAdvanceTurnsState(val);
    localStorage.setItem(StorageKey.AutoAdvanceTurns, val ? "true" : "false");
  }, []);

  const [countdown, setCountdown] = useState<number | null>(null);
  const prevRoundStatusRef = useRef<RoundStatus | undefined>(roundStatus);

  useEffect(() => {
    const isFinished =
      roundStatus === RoundStatus.Finished || roundStatus === RoundStatus.AllPressed;
    const wasActive =
      prevRoundStatusRef.current === RoundStatus.Active ||
      prevRoundStatusRef.current === RoundStatus.Checking ||
      prevRoundStatusRef.current === RoundStatus.Waiting;

    if (!hideAutoAdvance && autoAdvanceTurns && isFinished && wasActive && sessionTeams.length > 1) {
      setCountdown(3);
    } else if (!isFinished || hideAutoAdvance) {
      setCountdown(null);
    }
    prevRoundStatusRef.current = roundStatus;
  }, [roundStatus, autoAdvanceTurns, hideAutoAdvance, sessionTeams.length]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      nextTeamTurn();
      onResetRound?.();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, nextTeamTurn, onResetRound]);

  const cancelCountdown = useCallback(() => {
    setCountdown(null);
  }, []);

  if (sessionTeams.length === 0 || !activeTeam) return null;

  const teamOptions = sessionTeams.map((team, idx) => {
    const hasScoreRecorded = recordedStageTeamIds.includes(team.id);
    return {
      value: String(idx),
      label: `${idx + 1}. ${team.name} (${team.score})${hasScoreRecorded ? " ✓" : ""}`,
    };
  });

  return (
    <div className="mb-4 bg-card/80 dark:bg-zinc-900/50 border border-border/90 backdrop-blur-md rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3.5 shadow-lg shadow-zinc-900/5 dark:shadow-xl transition-all duration-300">
      {/* Left: Active Team Turn Highlight */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 shadow-lg"
          style={{
            backgroundColor: `${activeTeam.color}20`,
            borderColor: `${activeTeam.color}80`,
            boxShadow: `0 0 16px ${activeTeam.color}40`,
          }}
        >
          <Users className="w-5 h-5" style={{ color: activeTeam.color }} />
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
              {t("nowPlaying")}
            </span>
            <Badge
              variant="outline"
              className="text-[10px] py-0 px-2 font-mono bg-muted/60 dark:bg-zinc-950/80 border-border text-sky-700 dark:text-sky-400 shrink-0"
            >
              {activeTeamTurnIndex + 1} / {sessionTeams.length}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-extrabold text-base text-foreground whitespace-nowrap">
              {activeTeam.name}
            </h3>
            <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-400 shrink-0">
              ({activeTeam.score} {t("points")})
            </span>
          </div>
        </div>
      </div>

      {/* Right: Team Queue Dropdown, Auto-Advance Switch, Controls & Stage Leaderboard */}
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {sessionTeams.length > 1 && (
          <Select
            aria-label={t("nowPlaying")}
            value={String(activeTeamTurnIndex)}
            onChange={(e) => setTeamTurnIndex(Number(e.target.value))}
            options={teamOptions}
            wrapperClassName="w-auto min-w-[180px] sm:min-w-[210px] max-w-[280px]"
            className="bg-card dark:bg-zinc-950/80 font-medium text-foreground"
            style={{ borderColor: `${activeTeam.color}70` }}
          />
        )}

        {countdown !== null && (
          <div className="flex items-center gap-1.5 min-h-11 px-3 py-1 bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/50 rounded-xl text-amber-800 dark:text-amber-300 text-xs font-mono animate-pulse shadow-md">
            <Timer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-spin" />
            <span>
              {t("autoAdvancingCountdown")} {countdown}s...
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={cancelCountdown}
              className="min-h-9 min-w-9 h-9 w-9 p-0 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 rounded-lg ml-1"
              title={t("cancelAutoAdvance")}
              aria-label={t("cancelAutoAdvance")}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}

        {!hideAutoAdvance && (
          <div className="flex items-center gap-2 min-h-11 px-3 py-1 bg-muted/50 dark:bg-zinc-950/70 border border-border rounded-xl">
            <Switch
              checked={autoAdvanceTurns}
              onCheckedChange={(checked) => setAutoAdvanceTurns(checked)}
              label={t("autoAdvanceTurns")}
            />
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={prevTeamTurn}
          disabled={sessionTeams.length <= 1}
          className="rounded-xl border-border hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-30"
          title={t("prevTeam")}
          aria-label={t("prevTeam")}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={nextTeamTurn}
          disabled={sessionTeams.length <= 1}
          className="rounded-xl border-border hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-30"
          title={t("nextTeam")}
          aria-label={t("nextTeam")}
        >
          <ChevronRight className="w-4 h-4" />
        </Button>

        {recordedStageTeamIds.length > 0 && !stagePointsFinalized && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              finalizeStageRankings();
              onOpenLeaderboard();
            }}
            className="px-3.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t("finalizeStagePoints")}</span>
          </Button>
        )}

        {!hideLeaderboardButton && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenLeaderboard}
            className="px-3.5 text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl gap-1.5"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{t("viewStageLeaderboard")}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
