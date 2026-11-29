import { useCallback, useEffect, useRef } from "react";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useLatest } from "@/hooks/infra/useLatest";
import { createQuizHardwareSync } from "@/lib/quizHardwareSync";
import type { ButtonBox, QuizQuestionSlide, QuizSlide, Team } from "@/modes/types";
import { GameFormat, QuizInputMode, QuizSlideType, QuizStatus } from "@/types/enums";

export interface UseQuizHardwareBridgeOptions {
  boxes: readonly ButtonBox[];
  sessionTeams: readonly Team[];
  boxAssignments: Record<number, string>;
  gameFormat: GameFormat;
  inputMode: QuizInputMode;
  isMasterPaused: boolean;
  onReapplyStandbyColors?: () => Promise<void>;
}

export function useQuizHardwareBridge({
  boxes,
  sessionTeams,
  boxAssignments,
  gameFormat,
  inputMode,
  isMasterPaused,
  onReapplyStandbyColors,
}: UseQuizHardwareBridgeOptions) {
  const controllerRef = useRef(createQuizHardwareSync());

  const boxesRef = useLatest(boxes);
  const sessionTeamsRef = useLatest(sessionTeams);
  const boxAssignmentsRef = useLatest(boxAssignments);
  const gameFormatRef = useLatest(gameFormat);
  const inputModeRef = useLatest(inputMode);
  const isMasterPausedRef = useLatest(isMasterPaused);
  const stableReapplyStandby = useEventCallback(async () => {
    if (onReapplyStandbyColors) {
      await onReapplyStandbyColors();
    }
  });

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller.invalidateEpoch();
    };
  }, []);

  const syncForState = useCallback(
    (
      nextStatus: QuizStatus,
      slide: QuizSlide | null,
      selectedOptionIds: readonly string[],
      lockedOutIds: readonly string[],
      mappedOptionBoxes: Record<string, number>,
      optionColors: Record<string, string>
    ) => {
      const hw = controllerRef.current;
      const paused = isMasterPausedRef.current;
      const currentBoxes = boxesRef.current;

      if (nextStatus === QuizStatus.InfoSlide) {
        void hw.syncInfoSlide(currentBoxes, paused);
        return;
      }

      if (
        (nextStatus === QuizStatus.ShowQuestion || nextStatus === QuizStatus.InputOpen) &&
        slide?.type === QuizSlideType.Question
      ) {
        const isOpen = nextStatus === QuizStatus.InputOpen;
        if (inputModeRef.current === QuizInputMode.BuzzerRun) {
          void hw.syncBuzzerQuestion({
            boxes: currentBoxes,
            boxAssignments: boxAssignmentsRef.current,
            sessionTeams: sessionTeamsRef.current,
            gameFormat: gameFormatRef.current,
            lockedOutIds,
            isOpen,
            isMasterPaused: paused,
          });
        } else {
          void hw.syncChoiceQuestion({
            boxes: currentBoxes,
            mappedOptionBoxes,
            optionColors,
            selectedOptionIds,
            isOpen,
            isMasterPaused: paused,
          });
        }
      }
    },
    [
      isMasterPausedRef,
      boxesRef,
      inputModeRef,
      boxAssignmentsRef,
      sessionTeamsRef,
      gameFormatRef,
    ]
  );

  const syncBuzzedOrLockedIn = useCallback(
    (winnerBoxId: number | null, hexColor: string) => {
      void controllerRef.current.syncBuzzedOrLockedIn({
        winnerBoxId,
        hexColor,
        isMasterPaused: isMasterPausedRef.current,
      });
    },
    [isMasterPausedRef]
  );

  const toggleChoiceLed = useCallback(
    (boxId: number, optionHex: string, isSelected: boolean) => {
      void controllerRef.current.toggleChoiceMultiSelect({
        boxId,
        optionHex,
        isSelected,
        isMasterPaused: isMasterPausedRef.current,
      });
    },
    [isMasterPausedRef]
  );

  const syncTimeUp = useCallback(() => {
    void controllerRef.current.syncTimeUp(isMasterPausedRef.current);
  }, [isMasterPausedRef]);

  const syncReveal = useCallback(
    (
      slide: QuizQuestionSlide,
      isCorrect: boolean | null,
      selectedIds: readonly string[],
      mappedOptionBoxes: Record<string, number>,
      winningBoxId: number | null
    ) => {
      const hw = controllerRef.current;
      if (inputModeRef.current === QuizInputMode.Choice) {
        const correctIds = new Set(
          (slide.options ?? []).filter((o) => o.isCorrect).map((o) => o.id)
        );
        const correctBoxIds: number[] = [];
        const wrongSelectedBoxIds: number[] = [];
        for (const opt of slide.options ?? []) {
          const boxId = mappedOptionBoxes[opt.id];
          if (boxId === undefined) continue;
          if (correctIds.has(opt.id)) {
            correctBoxIds.push(boxId);
          } else if (selectedIds.includes(opt.id)) {
            wrongSelectedBoxIds.push(boxId);
          }
        }
        void hw.syncRevealAnswer({
          boxes: boxesRef.current,
          winningBoxId: null,
          isCorrect,
          correctBoxIds,
          wrongSelectedBoxIds,
          isChoiceMode: true,
          isMasterPaused: isMasterPausedRef.current,
        });
      } else {
        void hw.syncRevealAnswer({
          boxes: boxesRef.current,
          winningBoxId,
          isCorrect,
          isChoiceMode: false,
          isMasterPaused: isMasterPausedRef.current,
        });
      }
    },
    [inputModeRef, boxesRef, isMasterPausedRef]
  );

  const syncResetToStandby = useCallback(() => {
    void controllerRef.current.syncResetToStandby(
      stableReapplyStandby,
      isMasterPausedRef.current
    );
  }, [stableReapplyStandby, isMasterPausedRef]);

  return {
    syncForState,
    syncBuzzedOrLockedIn,
    toggleChoiceLed,
    syncTimeUp,
    syncReveal,
    syncResetToStandby,
  };
}
