import { useEffect, useRef } from "react";
import { useT } from "@/contexts/I18nContext";
import { useGameSessionState, useGameState } from "@/contexts/GameSessionContext";
import { useActiveTeam, useTeamsActions, useTeamsSelector } from "@/contexts/TeamsContext";
import { useLatest } from "@/hooks/infra/useLatest";
import { getAssignmentMode } from "@/modes/config";
import { OperatingMode, RoundResult, RoundStatus } from "@/modes/types";
import { ButtonAssignmentMode } from "@/types/enums";

interface TurnRecorderSlice {
  roundStatus: RoundStatus | undefined;
  roundResult: RoundResult | null | undefined;
  pressAllMaxMs: number;
  moleScore: number | undefined;
  moleMisses: number | undefined;
  colorMatchCurrentRound: number | undefined;
  colorMatchRoundsLimit: number | undefined;
  colorMatchScore: number | undefined;
  simonRound: number | undefined;
}

function shallowEqualTurnSlice(a: TurnRecorderSlice, b: TurnRecorderSlice): boolean {
  return (
    a.roundStatus === b.roundStatus &&
    a.roundResult === b.roundResult &&
    a.pressAllMaxMs === b.pressAllMaxMs &&
    a.moleScore === b.moleScore &&
    a.moleMisses === b.moleMisses &&
    a.colorMatchCurrentRound === b.colorMatchCurrentRound &&
    a.colorMatchRoundsLimit === b.colorMatchRoundsLimit &&
    a.colorMatchScore === b.colorMatchScore &&
    a.simonRound === b.simonRound
  );
}

/**
 * Subscribes to `GameSessionContext` state slices and records stage turn results
 * for `SharedTeamRotation` modes once per completed turn.
 */
export function useStageTurnRecorder(): void {
  const t = useT();
  const { mode, quizInputMode, quizScoringMode, quizPointsEnabled } =
    useGameSessionState();
  const gameFormat = useTeamsSelector((state) => state.gameFormat);
  const assignmentMode = getAssignmentMode(
    mode,
    gameFormat,
    quizInputMode,
    quizScoringMode,
    quizPointsEnabled
  );
  const activeTeam = useActiveTeam();
  const activeTeamRef = useLatest(activeTeam);
  const { recordStageTurnResult } = useTeamsActions();
  const tRef = useLatest(t);
  const lastRecordedTurnSignatureRef = useRef<string | null>(null);

  const turnSlice = useGameState((state): TurnRecorderSlice => {
    const timerValues =
      state.common?.roundStatus === RoundStatus.AllPressed && state.common.timers
        ? Object.values(state.common.timers)
        : [];
    return {
      roundStatus: state.common?.roundStatus,
      roundResult: state.common?.roundResult,
      pressAllMaxMs: timerValues.length > 0 ? Math.max(...timerValues) : 0,
      moleScore: state.whackMole?.score,
      moleMisses: state.whackMole?.misses,
      colorMatchCurrentRound: state.colorMatch?.currentRound,
      colorMatchRoundsLimit: state.colorMatch?.roundsLimit,
      colorMatchScore: state.colorMatch?.score,
      simonRound: state.simon?.round,
    };
  }, shallowEqualTurnSlice);

  useEffect(() => {
    lastRecordedTurnSignatureRef.current = null;
  }, [mode]);

  useEffect(() => {
    const { roundStatus } = turnSlice;

    if (
      roundStatus === undefined ||
      roundStatus === RoundStatus.Idle ||
      roundStatus === RoundStatus.Active ||
      roundStatus === RoundStatus.Waiting
    ) {
      lastRecordedTurnSignatureRef.current = null;
      return;
    }

    const currentActiveTeam = activeTeamRef.current;
    const translate = tRef.current;

    if (
      mode === OperatingMode.Quiz ||
      assignmentMode !== ButtonAssignmentMode.SharedTeamRotation ||
      !currentActiveTeam
    ) {
      return;
    }

    const activeTeamId = currentActiveTeam.id;

    if (mode === OperatingMode.PressAll && roundStatus === RoundStatus.AllPressed) {
      const maxMs = turnSlice.pressAllMaxMs;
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
    } else if (mode === OperatingMode.WhackMole && roundStatus === RoundStatus.Finished) {
      const score = turnSlice.moleScore ?? 0;
      const misses = turnSlice.moleMisses ?? 0;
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
      roundStatus === RoundStatus.Finished &&
      (turnSlice.colorMatchCurrentRound ?? 0) >= (turnSlice.colorMatchRoundsLimit ?? 1)
    ) {
      const score = turnSlice.colorMatchScore ?? 0;
      const limit = turnSlice.colorMatchRoundsLimit ?? 1;
      const sig = `colorMatch:${activeTeamId}:${score}:${limit}`;
      if (lastRecordedTurnSignatureRef.current !== sig) {
        lastRecordedTurnSignatureRef.current = sig;
        recordStageTurnResult({
          teamId: activeTeamId,
          rawScore: score,
          primaryMetric: `${score} / ${limit}`,
        });
      }
    } else if (mode === OperatingMode.Simon && roundStatus === RoundStatus.Finished) {
      const completed =
        turnSlice.roundResult === RoundResult.Success
          ? turnSlice.simonRound ?? 1
          : Math.max(0, (turnSlice.simonRound ?? 1) - 1);
      const sig = `simon:${activeTeamId}:${turnSlice.roundResult}:${completed}`;
      if (lastRecordedTurnSignatureRef.current !== sig) {
        lastRecordedTurnSignatureRef.current = sig;
        recordStageTurnResult({
          teamId: activeTeamId,
          rawScore: completed,
          primaryMetric: `${translate("simonRoundLabel")} ${completed}`,
        });
      }
    } else if (mode === OperatingMode.HotPotato && roundStatus === RoundStatus.Finished) {
      const won = turnSlice.roundResult === RoundResult.Success ? 1 : 0;
      const sig = `hotPotato:${activeTeamId}:${turnSlice.roundResult}`;
      if (lastRecordedTurnSignatureRef.current !== sig) {
        lastRecordedTurnSignatureRef.current = sig;
        recordStageTurnResult({
          teamId: activeTeamId,
          rawScore: won,
          primaryMetric: won ? translate("statusSuccess") : translate("statusFailed"),
        });
      }
    }
  }, [turnSlice, mode, assignmentMode, activeTeamRef, recordStageTurnResult, tRef]);
}
