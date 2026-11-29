import { DEFAULT_BOX_COLOR_HEX } from "@/modes/config";
import type {
  ButtonBox,
  QuizLeaderboardEntry,
  QuizOption,
  QuizProgram,
  QuizQuestionSlide,
  QuizSlide,
  Team,
} from "@/modes/types";
import { GameFormat, QuizScoringMode, QuizSlideType, QuizStatus } from "@/types/enums";

export const QUIZ_SHARED_SCORE_ID = "shared-team";

export interface OptionBoxMappingResult {
  mappedOptionBoxes: Record<string, number>;
  boxIdToOptionId: Record<number, string>;
  unmappedBoxIds: number[];
  isInsufficientBoxes: boolean;
}

/**
 * Returns active, non-excluded, online boxes sorted strictly by ascending `box.id`.
 */
export function getEligibleActiveBoxes(boxes: readonly ButtonBox[]): ButtonBox[] {
  return [...boxes]
    .filter((box) => !box.isExcluded && !box.isOffline)
    .sort((a, b) => a.id - b.id);
}

/**
 * Deterministically maps ascending `box.id` physical boxes to `options[0..N-1]`.
 */
export function mapBoxesToOptions(
  boxes: readonly ButtonBox[],
  options: readonly QuizOption[]
): OptionBoxMappingResult {
  const activeBoxes = getEligibleActiveBoxes(boxes);
  const mappedOptionBoxes: Record<string, number> = {};
  const boxIdToOptionId: Record<number, string> = {};
  const unmappedBoxIds: number[] = [];

  for (let i = 0; i < activeBoxes.length; i += 1) {
    const box = activeBoxes[i];
    if (!box) continue;
    const option = options[i];
    if (option) {
      mappedOptionBoxes[option.id] = box.id;
      boxIdToOptionId[box.id] = option.id;
    } else {
      unmappedBoxIds.push(box.id);
    }
  }

  return {
    mappedOptionBoxes,
    boxIdToOptionId,
    unmappedBoxIds,
    isInsufficientBoxes: activeBoxes.length < options.length,
  };
}

/**
 * Assigns distinct palette colors sequentially to each option.
 */
export function buildOptionColors(
  options: readonly QuizOption[],
  paletteColors: readonly string[]
): Record<string, string> {
  const colors = paletteColors.length > 0 ? paletteColors : [DEFAULT_BOX_COLOR_HEX];
  const result: Record<string, string> = {};
  for (let i = 0; i < options.length; i += 1) {
    const opt = options[i];
    if (!opt) continue;
    result[opt.id] = colors[i % colors.length] ?? DEFAULT_BOX_COLOR_HEX;
  }
  return result;
}

export function getSlidePoints(slide: QuizQuestionSlide, program: QuizProgram): number {
  if (!program.pointsEnabled) return 0;
  return slide.points ?? program.defaultPoints;
}

export function getSlidePenalty(slide: QuizQuestionSlide, program: QuizProgram): number {
  if (!program.pointsEnabled) return 0;
  return slide.penaltyPoints ?? program.defaultPenalty;
}

export function getSlideTimerMs(slide: QuizQuestionSlide, program: QuizProgram): number {
  if (!program.timerEnabled) return 0;
  const sec = slide.timerSeconds ?? program.defaultTimerSeconds;
  return Math.max(0, Math.min(300, sec)) * 1000;
}

export function getInitialStatusForSlide(
  slide: QuizSlide | null,
  autoOpenInput = false
): QuizStatus {
  if (!slide) return QuizStatus.Idle;
  if (slide.type === QuizSlideType.Info) return QuizStatus.InfoSlide;
  return autoOpenInput ? QuizStatus.InputOpen : QuizStatus.ShowQuestion;
}

export function computeRemainingTimerMs(
  timerRemainingMs: number,
  timerAnchorAt: number | null,
  nowMs: number
): number {
  if (timerAnchorAt === null) {
    return Math.max(0, timerRemainingMs);
  }
  const elapsed = Math.max(0, nowMs - timerAnchorAt);
  return Math.max(0, timerRemainingMs - elapsed);
}

export interface ChoiceEvaluationResult {
  isCorrect: boolean;
  correctOptionIds: string[];
}

/**
 * Evaluates Choice selections.
 * When `allowSingleCorrectWin === true`, a single selected `isCorrect` option wins.
 * Otherwise (`correctCount === 1` or `>= 2`), requires an exact set match against all `isCorrect` options.
 */
export function evaluateChoiceSelection(
  slide: QuizQuestionSlide,
  selectedOptionIds: readonly string[]
): ChoiceEvaluationResult {
  const options = slide.options ?? [];
  const correctOptionIds = options.filter((o) => o.isCorrect).map((o) => o.id);
  if (correctOptionIds.length === 0 || selectedOptionIds.length === 0) {
    return { isCorrect: false, correctOptionIds };
  }

  const correctSet = new Set(correctOptionIds);
  const selectedSet = new Set(selectedOptionIds);

  if (slide.allowSingleCorrectWin === true) {
    const anyCorrectPicked = Array.from(selectedSet).some((id) => correctSet.has(id));
    return { isCorrect: anyCorrectPicked, correctOptionIds };
  }

  const isExactMatch =
    selectedSet.size === correctSet.size &&
    correctOptionIds.every((id) => selectedSet.has(id));
  return { isCorrect: isExactMatch, correctOptionIds };
}

export interface BuzzerPressResolution {
  accepted: boolean;
  responderId: string | null;
}

export function resolveBuzzerPress(params: {
  status: QuizStatus;
  boxId: number;
  gameFormat: GameFormat;
  boxAssignments: Record<number, string>;
  sessionTeams: readonly Team[];
  lockedOutIds: readonly string[];
}): BuzzerPressResolution {
  if (params.status !== QuizStatus.InputOpen) {
    return { accepted: false, responderId: null };
  }

  if (params.gameFormat === GameFormat.Team) {
    const teamId = params.boxAssignments[params.boxId];
    if (!teamId || !params.sessionTeams.some((t) => t.id === teamId)) {
      return { accepted: false, responderId: null };
    }
    if (params.lockedOutIds.includes(teamId)) {
      return { accepted: false, responderId: null };
    }
    return { accepted: true, responderId: teamId };
  }

  const soloId = `box-${params.boxId}`;
  if (params.lockedOutIds.includes(soloId)) {
    return { accepted: false, responderId: null };
  }
  return { accepted: true, responderId: soloId };
}

export interface ChoicePressResolution {
  accepted: boolean;
  action: "none" | "lock_in" | "toggle";
  nextSelectedOptionIds: string[];
  nextStatus: QuizStatus;
}

export function resolveChoicePress(params: {
  status: QuizStatus;
  slide: QuizQuestionSlide;
  optionId: string;
  selectedOptionIds: readonly string[];
}): ChoicePressResolution {
  if (params.status !== QuizStatus.InputOpen) {
    return {
      accepted: false,
      action: "none",
      nextSelectedOptionIds: [...params.selectedOptionIds],
      nextStatus: params.status,
    };
  }

  const options = params.slide.options ?? [];
  if (!options.some((opt) => opt.id === params.optionId)) {
    return {
      accepted: false,
      action: "none",
      nextSelectedOptionIds: [...params.selectedOptionIds],
      nextStatus: params.status,
    };
  }

  const correctCount = options.filter((opt) => opt.isCorrect).length;
  const isSingleLockMode = correctCount <= 1 || params.slide.allowSingleCorrectWin === true;

  if (isSingleLockMode) {
    return {
      accepted: true,
      action: "lock_in",
      nextSelectedOptionIds: [params.optionId],
      nextStatus: QuizStatus.LockedIn,
    };
  }

  const exists = params.selectedOptionIds.includes(params.optionId);
  const nextSelectedOptionIds = exists
    ? params.selectedOptionIds.filter((id) => id !== params.optionId)
    : [...params.selectedOptionIds, params.optionId];

  return {
    accepted: true,
    action: "toggle",
    nextSelectedOptionIds,
    nextStatus: QuizStatus.InputOpen,
  };
}

export function areAnyUnlockedRespondersRemaining(params: {
  gameFormat: GameFormat;
  sessionTeams: readonly Team[];
  boxAssignments: Record<number, string>;
  boxes: readonly ButtonBox[];
  lockedOutIds: readonly string[];
}): boolean {
  const lockedSet = new Set(params.lockedOutIds);
  if (params.gameFormat === GameFormat.Team) {
    const activeBoxes = getEligibleActiveBoxes(params.boxes);
    if (activeBoxes.length === 0) {
      return params.sessionTeams.some((team) => !lockedSet.has(team.id));
    }
    const boundTeamIds = new Set<string>();
    for (const box of activeBoxes) {
      const assigned = params.boxAssignments[box.id];
      if (assigned) boundTeamIds.add(assigned);
    }
    const candidates =
      boundTeamIds.size > 0
        ? params.sessionTeams.filter((team) => boundTeamIds.has(team.id))
        : params.sessionTeams;
    return candidates.some((team) => !lockedSet.has(team.id));
  }

  const activeBoxes = getEligibleActiveBoxes(params.boxes);
  if (activeBoxes.length === 0) return !lockedSet.has(QUIZ_SHARED_SCORE_ID);
  return activeBoxes.some((box) => !lockedSet.has(`box-${box.id}`));
}

export function computeQuizLeaderboard(
  scoringMode: QuizScoringMode,
  sessionTeams: readonly Team[]
): QuizLeaderboardEntry[] {
  if (scoringMode === QuizScoringMode.SharedScore) {
    return [];
  }

  const raw = sessionTeams.map((team) => ({
    id: team.id,
    name: team.name,
    color: team.color || DEFAULT_BOX_COLOR_HEX,
    score: team.score,
  }));

  const sorted = [...raw].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name);
  });

  const result: QuizLeaderboardEntry[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    if (!item) continue;
    const prev = sorted[i - 1];
    const prevEntry = result[i - 1];
    const rank = prev && prevEntry && prev.score === item.score ? prevEntry.rank : i + 1;
    result.push({
      ...item,
      rank,
    });
  }
  return result;
}
