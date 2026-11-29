import {
  lazy,
  type ComponentType,
  type LazyExoticComponent,
} from "react";
import { MODE_METADATA_CONFIG, type ModeMetadata } from "./config";
import type { ButtonBox, ProjectorSnapshot } from "./types";
import {
  ButtonAssignmentMode,
  FastestFingerPhase,
  GameFormat,
  OperatingMode,
  RoundStatus,
  SimonPhase,
} from "@/types/enums";

export interface ModeAdminProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onResetPressed?: () => void;
}

export type LazyPresenter = ReturnType<typeof lazy>;

export interface ModeDefinition {
  id: OperatingMode;
  meta: ModeMetadata;
  Admin: LazyExoticComponent<ComponentType<ModeAdminProps>>;
  Presenter: LazyPresenter;
  selectProjectorSlice: (snap: ProjectorSnapshot) => Record<string, unknown>;
}

export const MODE_REGISTRY: Record<OperatingMode, ModeDefinition> = {
  [OperatingMode.Simple]: {
    id: OperatingMode.Simple,
    meta: MODE_METADATA_CONFIG[OperatingMode.Simple],
    Admin: lazy(() =>
      import("@/components/modes/simple/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/simple/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.FirstWin]: {
    id: OperatingMode.FirstWin,
    meta: MODE_METADATA_CONFIG[OperatingMode.FirstWin],
    Admin: lazy(() =>
      import("@/components/modes/firstWin/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/firstWin/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      winnerId: snap.gameState.common?.winnerId ?? null,
      boxes: snap.boxes,
      timers: snap.gameState.common?.timers ?? {},
      assignmentMode:
        snap.gameState.assignmentMode ?? ButtonAssignmentMode.DirectEmulation,
      boxAssignments: snap.gameState.boxAssignments ?? {},
      sessionTeams: snap.gameState.sessionTeams ?? [],
      gameFormat: snap.gameState.gameFormat ?? GameFormat.Team,
    }),
  },
  [OperatingMode.PressAll]: {
    id: OperatingMode.PressAll,
    meta: MODE_METADATA_CONFIG[OperatingMode.PressAll],
    Admin: lazy(() =>
      import("@/components/modes/pressAll/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/pressAll/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      boxes: snap.boxes,
      timers: snap.gameState.common?.timers ?? {},
    }),
  },
  [OperatingMode.ColorMatch]: {
    id: OperatingMode.ColorMatch,
    meta: MODE_METADATA_CONFIG[OperatingMode.ColorMatch],
    Admin: lazy(() =>
      import("@/components/modes/colorMatch/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/colorMatch/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      targetBoxId: snap.gameState.colorMatch?.targetBoxId ?? null,
      boxColors: snap.gameState.common?.boxColors ?? {},
      roundResult: snap.gameState.common?.roundResult ?? null,
      boxes: snap.boxes,
      currentRound: snap.gameState.colorMatch?.currentRound ?? 0,
      roundsLimit: snap.gameState.colorMatch?.roundsLimit ?? 5,
      score: snap.gameState.colorMatch?.score ?? 0,
      misses: snap.gameState.colorMatch?.misses ?? 0,
    }),
  },
  [OperatingMode.Simon]: {
    id: OperatingMode.Simon,
    meta: MODE_METADATA_CONFIG[OperatingMode.Simon],
    Admin: lazy(() =>
      import("@/components/modes/simon/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/simon/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      roundResult: snap.gameState.common?.roundResult ?? null,
      simonSequence: snap.gameState.simon?.sequence ?? [],
      simonCurrentStep: snap.gameState.simon?.currentStep ?? 0,
      simonPhase: snap.gameState.simon?.phase ?? SimonPhase.Idle,
      simonRound: snap.gameState.simon?.round ?? 0,
      boxes: snap.boxes,
      boxColors: snap.gameState.common?.boxColors ?? {},
    }),
  },
  [OperatingMode.HotPotato]: {
    id: OperatingMode.HotPotato,
    meta: MODE_METADATA_CONFIG[OperatingMode.HotPotato],
    Admin: lazy(() =>
      import("@/components/modes/hotPotato/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/hotPotato/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      winnerId: snap.gameState.common?.winnerId ?? null,
      hotBoxId: snap.gameState.hotPotato?.hotBoxId ?? null,
      roundResult: snap.gameState.common?.roundResult ?? null,
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.FastestFinger]: {
    id: OperatingMode.FastestFinger,
    meta: MODE_METADATA_CONFIG[OperatingMode.FastestFinger],
    Admin: lazy(() =>
      import("@/components/modes/fastestFinger/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/fastestFinger/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      ffPhase: snap.gameState.fastestFinger?.phase ?? FastestFingerPhase.Idle,
      ffDisqualified: snap.gameState.fastestFinger?.disqualified ?? [],
      ffReactionMs: snap.gameState.fastestFinger?.reactionMs ?? null,
      winnerId: snap.gameState.common?.winnerId ?? null,
      boxes: snap.boxes,
      timers: snap.gameState.common?.timers ?? {},
      currentRound: snap.gameState.fastestFinger?.currentRound ?? 0,
      roundsLimit: snap.gameState.fastestFinger?.roundsLimit ?? 5,
      scores: snap.gameState.fastestFinger?.scores ?? {},
      bestReactions: snap.gameState.fastestFinger?.bestReactions ?? {},
      boxAssignments: snap.gameState.boxAssignments ?? {},
      sessionTeams: snap.gameState.sessionTeams ?? [],
      gameFormat: snap.gameState.gameFormat ?? GameFormat.Team,
    }),
  },
  [OperatingMode.WhackMole]: {
    id: OperatingMode.WhackMole,
    meta: MODE_METADATA_CONFIG[OperatingMode.WhackMole],
    Admin: lazy(() =>
      import("@/components/modes/whackMole/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/whackMole/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      moleBoxId: snap.gameState.whackMole?.moleBoxId ?? null,
      moleScore: snap.gameState.whackMole?.score ?? 0,
      moleMisses: snap.gameState.whackMole?.misses ?? 0,
      moleScoreLimit: snap.gameState.whackMole?.scoreLimit ?? 10,
      moleTimeLimit: snap.gameState.whackMole?.timeLimit ?? 60,
      moleTimeRemaining: snap.gameState.whackMole?.timeRemaining ?? 60,
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.Elimination]: {
    id: OperatingMode.Elimination,
    meta: MODE_METADATA_CONFIG[OperatingMode.Elimination],
    Admin: lazy(() =>
      import("@/components/modes/elimination/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/elimination/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      roundStatus: snap.gameState.common?.roundStatus ?? RoundStatus.Idle,
      elimPressTimestamps: snap.gameState.elimination?.pressTimestamps ?? {},
      elimEliminatedIds: snap.gameState.elimination?.eliminatedIds ?? [],
      elimRound: snap.gameState.elimination?.round ?? 0,
      elimWinnerId: snap.gameState.elimination?.winnerId ?? null,
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.GuessMovie]: {
    id: OperatingMode.GuessMovie,
    meta: MODE_METADATA_CONFIG[OperatingMode.GuessMovie],
    Admin: lazy(() =>
      import("@/components/modes/guessMovie/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/guessMovie/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      guessMovieState: snap.gameState.guessMovie,
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.GuessPicture]: {
    id: OperatingMode.GuessPicture,
    meta: MODE_METADATA_CONFIG[OperatingMode.GuessPicture],
    Admin: lazy(() =>
      import("@/components/modes/guessPicture/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/guessPicture/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      guessPictureState: snap.gameState.guessPicture,
      boxes: snap.boxes,
    }),
  },
  [OperatingMode.Quiz]: {
    id: OperatingMode.Quiz,
    meta: MODE_METADATA_CONFIG[OperatingMode.Quiz],
    Admin: lazy(() =>
      import("@/components/modes/quiz/admin-controls").then((m) => ({
        default: m.AdminControls,
      }))
    ),
    Presenter: lazy(() =>
      import("@/components/modes/quiz/presenter-view").then((m) => ({
        default: m.PresenterView,
      }))
    ),
    selectProjectorSlice: (snap) => ({
      quizState: snap.gameState.quiz,
      boxes: snap.boxes,
      sessionTeams: snap.gameState.sessionTeams ?? [],
      gameFormat: snap.gameState.gameFormat ?? GameFormat.Team,
    }),
  },
};
