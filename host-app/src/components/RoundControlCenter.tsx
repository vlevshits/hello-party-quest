import { useCallback, useRef } from "react";
import { AlertCircle, AlertTriangle, RotateCcw } from "lucide-react";
import { OperatingMode, GameStateSync, RoundStatus, RoundResult } from "../modes/types";
import { getAssignmentMode } from "../modes/config";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, Button, ErrorBoundary } from "@/components/ui";
import { useToast } from "@/contexts/ToastContext";
import { AdminControls as SimpleControls } from "./modes/simple/admin-controls";
import { AdminControls as FirstWinControls } from "./modes/firstWin/admin-controls";
import { AdminControls as PressAllControls } from "./modes/pressAll/admin-controls";
import { AdminControls as ColorMatchControls } from "./modes/colorMatch/admin-controls";
import { AdminControls as SimonControls } from "./modes/simon/admin-controls";
import { AdminControls as HotPotatoControls } from "./modes/hotPotato/admin-controls";
import { AdminControls as FastestFingerControls } from "./modes/fastestFinger/admin-controls";
import { AdminControls as WhackMoleControls } from "./modes/whackMole/admin-controls";
import { AdminControls as EliminationControls } from "./modes/elimination/admin-controls";
import { AdminControls as GuessMovieControls } from "./modes/guessMovie/admin-controls";
import { AdminControls as GuessPictureControls } from "./modes/guessPicture/admin-controls";
import { ButtonAssignmentMode } from "../types/enums";
import { useT } from "../contexts/I18nContext";
import { useBoxes, useDevicesActions } from "../contexts/DevicesContext";
import { useGameSessionActions, useGameSessionState } from "../contexts/GameSessionContext";
import { useActiveTeam, useTeamsActions, useTeamsSelector } from "../contexts/TeamsContext";
import { useLatest } from "../hooks/infra/useLatest";

const MODE_ACCENT_STYLES: Record<OperatingMode, { border: string; glow: string }> = {
  [OperatingMode.Simple]: {
    border: "border-amber-500/30 hover:border-amber-500/50",
    glow: "shadow-amber-950/20",
  },
  [OperatingMode.FirstWin]: {
    border: "border-green-500/30 hover:border-green-500/50",
    glow: "shadow-green-950/20",
  },
  [OperatingMode.PressAll]: {
    border: "border-sky-500/30 hover:border-sky-500/50",
    glow: "shadow-sky-950/20",
  },
  [OperatingMode.ColorMatch]: {
    border: "border-pink-500/30 hover:border-pink-500/50",
    glow: "shadow-pink-950/20",
  },
  [OperatingMode.Simon]: {
    border: "border-violet-500/30 hover:border-violet-500/50",
    glow: "shadow-violet-950/20",
  },
  [OperatingMode.HotPotato]: {
    border: "border-orange-500/30 hover:border-orange-500/50",
    glow: "shadow-orange-950/20",
  },
  [OperatingMode.FastestFinger]: {
    border: "border-yellow-500/30 hover:border-yellow-500/50",
    glow: "shadow-yellow-950/20",
  },
  [OperatingMode.WhackMole]: {
    border: "border-emerald-500/30 hover:border-emerald-500/50",
    glow: "shadow-emerald-950/20",
  },
  [OperatingMode.Elimination]: {
    border: "border-red-500/30 hover:border-red-500/50",
    glow: "shadow-red-950/20",
  },
  [OperatingMode.GuessMovie]: {
    border: "border-rose-500/30 hover:border-rose-500/50",
    glow: "shadow-rose-950/20",
  },
  [OperatingMode.GuessPicture]: {
    border: "border-cyan-500/30 hover:border-cyan-500/50",
    glow: "shadow-cyan-950/20",
  },
};

export function RoundControlCenter() {
  const t = useT();
  const { mode, isMasterPaused } = useGameSessionState();
  const { setRoundActive: onRoundActiveChange, publishGameState: onGameStateChange } =
    useGameSessionActions();
  const boxes = useBoxes();
  const { clearAllPressedStates: onResetPressed } = useDevicesActions();
  const gameFormat = useTeamsSelector((state) => state.gameFormat);
  const assignmentMode = getAssignmentMode(mode, gameFormat);
  const accent = MODE_ACCENT_STYLES[mode] || MODE_ACCENT_STYLES[OperatingMode.Simple];
  const { toast } = useToast();
  const lastRecordedTurnSignatureRef = useRef<string | null>(null);
  const activeTeam = useActiveTeam();
  const activeTeamRef = useLatest(activeTeam);
  const { recordStageTurnResult } = useTeamsActions();
  const tRef = useLatest(t);

  const handleModeStateChange = useCallback(
    (state: GameStateSync) => {
      onGameStateChange?.(state);

      if (
        state.roundStatus === RoundStatus.Idle ||
        state.roundStatus === RoundStatus.Active ||
        state.roundStatus === RoundStatus.Waiting
      ) {
        lastRecordedTurnSignatureRef.current = null;
        return;
      }

      const currentActiveTeam = activeTeamRef.current;
      const translate = tRef.current;

      if (
        assignmentMode !== ButtonAssignmentMode.SharedTeamRotation ||
        !currentActiveTeam
      ) {
        return;
      }

      const activeTeamId = currentActiveTeam.id;

      if (mode === OperatingMode.PressAll && state.roundStatus === RoundStatus.AllPressed) {
        const timerValues = Object.values(state.timers || {});
        const maxMs = timerValues.length > 0 ? Math.max(...timerValues) : 0;
        const sig = `pressAll:${activeTeamId}:${maxMs}`;
        if (lastRecordedTurnSignatureRef.current !== sig) {
          lastRecordedTurnSignatureRef.current = sig;
          recordStageTurnResult({
            teamId: activeTeamId,
            rawScore: 1,
            sortMetric: maxMs,
            lowerIsBetter: true,
            primaryMetric: `${(maxMs / 1000).toFixed(2)}s`,
          });
        }
      } else if (mode === OperatingMode.WhackMole && state.roundStatus === RoundStatus.Finished) {
        const score = state.moleScore ?? 0;
        const misses = state.moleMisses ?? 0;
        const sig = `whackMole:${activeTeamId}:${score}:${misses}`;
        if (lastRecordedTurnSignatureRef.current !== sig) {
          lastRecordedTurnSignatureRef.current = sig;
          recordStageTurnResult({
            teamId: activeTeamId,
            rawScore: score,
            sortMetric: score * 1000 - misses,
            primaryMetric: `${score} ${translate("points")}`,
          });
        }
      } else if (
        mode === OperatingMode.ColorMatch &&
        state.roundStatus === RoundStatus.Finished &&
        (state.colorMatchCurrentRound ?? 0) >= (state.colorMatchRoundsLimit ?? 1)
      ) {
        const score = state.colorMatchScore ?? 0;
        const limit = state.colorMatchRoundsLimit ?? 1;
        const sig = `colorMatch:${activeTeamId}:${score}:${limit}`;
        if (lastRecordedTurnSignatureRef.current !== sig) {
          lastRecordedTurnSignatureRef.current = sig;
          recordStageTurnResult({
            teamId: activeTeamId,
            rawScore: score,
            primaryMetric: `${score} / ${limit}`,
          });
        }
      } else if (mode === OperatingMode.Simon && state.roundStatus === RoundStatus.Finished) {
        const completed =
          state.roundResult === RoundResult.Success
            ? state.simonRound ?? 1
            : Math.max(0, (state.simonRound ?? 1) - 1);
        const sig = `simon:${activeTeamId}:${state.roundResult}:${completed}`;
        if (lastRecordedTurnSignatureRef.current !== sig) {
          lastRecordedTurnSignatureRef.current = sig;
          recordStageTurnResult({
            teamId: activeTeamId,
            rawScore: completed,
            primaryMetric: `${translate("simonRoundLabel")} ${completed}`,
          });
        }
      } else if (mode === OperatingMode.HotPotato && state.roundStatus === RoundStatus.Finished) {
        const won = state.roundResult === RoundResult.Success ? 1 : 0;
        const sig = `hotPotato:${activeTeamId}:${state.roundResult}`;
        if (lastRecordedTurnSignatureRef.current !== sig) {
          lastRecordedTurnSignatureRef.current = sig;
          recordStageTurnResult({
            teamId: activeTeamId,
            rawScore: won,
            primaryMetric: won ? translate("statusSuccess") : translate("statusFailed"),
          });
        }
      }
    },
    [assignmentMode, mode, onGameStateChange, activeTeamRef, recordStageTurnResult, tRef]
  );

  return (
    <section
      className={cn(
        "mb-6 bg-card/40 border backdrop-blur-md rounded-3xl p-5 shadow-xl transition-all duration-300",
        accent.border,
        accent.glow
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">
          {t("roundControl")}
        </span>
      </div>

      {boxes.length === 0 && mode !== OperatingMode.Simple && (
        <Alert variant="warning" className="mb-4">
          <AlertCircle className="w-4 h-4" />
          <AlertDescription>{t("connectDevicesToStart")}</AlertDescription>
        </Alert>
      )}
      <ErrorBoundary
        resetKeys={[mode]}
        onError={(error, info) => {
          console.error("[ModeAdminError]", error, info);
          toast.error(t("errorGeneric"));
        }}
        fallback={(_error, reset) => (
          <div className="rounded-2xl border border-red-500/30 bg-red-950/20 p-5 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-100">{t("errorBoundaryTitle")}</p>
            <p className="mt-1 text-xs text-zinc-400">{t("errorGeneric")}</p>
            <Button
              variant="outline"
              className="mt-4 min-h-11 gap-2"
              onClick={() => {
                onResetPressed?.();
                reset();
              }}
            >
              <RotateCcw className="h-4 w-4" />
              {t("errorResetMode")}
            </Button>
          </div>
        )}
      >
        {mode === OperatingMode.Simple && (
          <SimpleControls
            boxes={boxes}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
            onResetPressed={onResetPressed}
          />
        )}
        {mode === OperatingMode.FirstWin && (
          <FirstWinControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.PressAll && (
          <PressAllControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.ColorMatch && (
          <ColorMatchControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.Simon && (
          <SimonControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.HotPotato && (
          <HotPotatoControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.FastestFinger && (
          <FastestFingerControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.WhackMole && (
          <WhackMoleControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.Elimination && (
          <EliminationControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.GuessMovie && (
          <GuessMovieControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
        {mode === OperatingMode.GuessPicture && (
          <GuessPictureControls
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onRoundActiveChange={onRoundActiveChange}
            onGameStateChange={handleModeStateChange}
          />
        )}
      </ErrorBoundary>
    </section>
  );
}
