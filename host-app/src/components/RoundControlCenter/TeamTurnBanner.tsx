import { useEffect, useRef, useState, useCallback } from "react";
import { ChevronLeft, ChevronRight, Trophy, Users, Timer, X, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/input/switch";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { RoundStatus } from "../../modes/types";
import { StorageKey } from "../../types/enums";
import { TranslateFn } from "../../hooks/useI18n";

interface TeamTurnBannerProps {
  teamManager: TeamManagerHook;
  onOpenLeaderboard: () => void;
  t: TranslateFn;
  roundStatus?: RoundStatus;
  onResetRound?: () => void;
}

export function TeamTurnBanner({
  teamManager,
  onOpenLeaderboard,
  t,
  roundStatus,
  onResetRound,
}: TeamTurnBannerProps) {
  const {
    sessionTeams,
    activeTeam,
    activeTeamTurnIndex,
    nextTeamTurn,
    prevTeamTurn,
    setTeamTurnIndex,
    recordedStageTeamIds,
    stagePointsFinalized,
    finalizeStageRankings,
  } = teamManager;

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

    if (autoAdvanceTurns && isFinished && wasActive && sessionTeams.length > 1) {
      setCountdown(3);
    } else if (!isFinished) {
      setCountdown(null);
    }
    prevRoundStatusRef.current = roundStatus;
  }, [roundStatus, autoAdvanceTurns, sessionTeams.length]);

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

  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!carouselRef.current) return;
    const activeBtn = carouselRef.current.querySelector<HTMLElement>('[data-active="true"]');
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeTeamTurnIndex]);

  if (sessionTeams.length === 0 || !activeTeam) return null;

  return (
    <div className="mb-4 bg-zinc-900/50 border border-zinc-800/90 backdrop-blur-md rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-xl transition-all duration-300">
      {/* Left: Active Team Turn Highlight */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="w-11 h-11 rounded-2xl border flex items-center justify-center text-white shrink-0 shadow-lg"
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
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 whitespace-nowrap">
              {t("nowPlaying")}
            </span>
            <Badge
              variant="outline"
              className="text-[10px] py-0 px-2 font-mono bg-zinc-950/80 border-zinc-800 text-sky-400 shrink-0"
            >
              {activeTeamTurnIndex + 1} / {sessionTeams.length}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-extrabold text-base text-zinc-100 whitespace-nowrap">
              {activeTeam.name}
            </h3>
            <span className="font-mono text-xs font-bold text-sky-400 shrink-0">
              ({activeTeam.score} {t("points")})
            </span>
          </div>
        </div>
      </div>

      {/* Center: Turn Queue Carousel Indicator */}
      <div
        ref={carouselRef}
        className="flex items-center gap-2 overflow-x-auto py-1.5 px-1 min-w-0 flex-1 scrollbar-none"
      >
        {sessionTeams.map((team, idx) => {
          const isActive = idx === activeTeamTurnIndex;
          const hasScoreRecorded = recordedStageTeamIds.includes(team.id);

          return (
            <button
              key={team.id}
              type="button"
              data-active={isActive ? "true" : "false"}
              onClick={() => setTeamTurnIndex(idx)}
              className={`min-h-11 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 border active:scale-[0.98] ${isActive
                ? "bg-zinc-800 text-zinc-100 shadow-md ring-1 ring-white/20"
                : "bg-zinc-950/60 text-zinc-400 border-zinc-800/80 hover:border-zinc-700 hover:text-zinc-300"
                }`}
              style={{
                borderColor: isActive ? activeTeam.color : undefined,
              }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: team.color }}
              />
              <span className="whitespace-nowrap font-medium">{team.name}</span>
              {hasScoreRecorded && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Right: Auto-Advance Switch, Controls & Stage Leaderboard */}
      <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-end md:self-center">
        {countdown !== null && (
          <div className="flex items-center gap-1.5 min-h-11 px-3 py-1 bg-amber-500/20 border border-amber-500/50 rounded-xl text-amber-300 text-xs font-mono animate-pulse shadow-md">
            <Timer className="w-3.5 h-3.5 text-amber-400 animate-spin" />
            <span>
              {t("autoAdvancingCountdown")} {countdown}s...
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={cancelCountdown}
              className="min-h-9 min-w-9 h-9 w-9 p-0 hover:bg-amber-500/30 text-amber-200 rounded-lg ml-1"
              title={t("cancelAutoAdvance")}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}

        <div className="flex items-center gap-2 min-h-11 px-3 py-1 bg-zinc-950/70 border border-zinc-800 rounded-xl">
          <Switch
            checked={autoAdvanceTurns}
            onChange={(checked) => setAutoAdvanceTurns(checked)}
            label={t("autoAdvanceTurns")}
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={prevTeamTurn}
          disabled={sessionTeams.length <= 1}
          className="rounded-xl border-zinc-800 hover:text-sky-300 disabled:opacity-30"
          title={t("prevTeam")}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={nextTeamTurn}
          disabled={sessionTeams.length <= 1}
          className="rounded-xl border-zinc-800 hover:text-sky-300 disabled:opacity-30"
          title={t("nextTeam")}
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

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onOpenLeaderboard}
          className="px-3.5 text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-xl gap-1.5"
        >
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span>{t("viewStageLeaderboard")}</span>
        </Button>
      </div>
    </div>
  );
}
