import { useMemo } from "react";
import { CheckCircle2, Lock, Plus, RotateCcw, Sparkles, Trophy, Users, XCircle } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { isLightHexColor } from "@/data/palettes";
import { useGlobalHotkeys } from "@/hooks/infra/useGlobalHotkeys";
import { cn } from "@/lib/utils";
import { QUIZ_SHARED_SCORE_ID } from "@/modes/quiz";
import type { ButtonBox, QuizSlide, Team } from "@/modes/types";
import { QuizInputMode, QuizScoringMode, QuizSlideType, QuizStatus } from "@/types/enums";

export interface QuizAdjudicationState {
  inputMode: QuizInputMode;
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
  sharedScore: number;
  status: QuizStatus;
  slide: QuizSlide | null;
  boxes: ButtonBox[];
  buzzedTeamId: string | null;
  lockedOutIds: string[];
  selectedOptionIds: string[];
  mappedOptionBoxes: Record<string, number>;
  optionColors: Record<string, string>;
  sessionTeams: Team[];
  activeTeamTurnId: string | null;
  isSlideAdjudicated: boolean;
}

export interface QuizAdjudicationActions {
  onCorrect: () => void;
  onIncorrect: () => void;
  onReopenInput: () => void;
  onBuzz: (responderId: string) => boolean;
  onPickOption: (optionId: string) => void;
  onAdjustScore: (targetId: string | null, delta: number) => void;
  onOpenTeams: () => void;
}

export interface QuizAdjudicationPanelProps {
  state: QuizAdjudicationState;
  actions: QuizAdjudicationActions;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export function QuizAdjudicationPanel({
  state,
  actions,
}: QuizAdjudicationPanelProps) {
  const {
    inputMode,
    scoringMode,
    pointsEnabled,
    sharedScore,
    status,
    slide,
    boxes,
    buzzedTeamId,
    lockedOutIds,
    selectedOptionIds,
    mappedOptionBoxes,
    optionColors,
    sessionTeams,
    activeTeamTurnId,
    isSlideAdjudicated,
  } = state;
  const t = useT();

  const questionSlide = slide?.type === QuizSlideType.Question ? slide : null;
  const options = useMemo(
    () => questionSlide?.options ?? [],
    [questionSlide?.options]
  );

  useGlobalHotkeys(
    useMemo(
      () => ({
        Digit1: () => options[0] && actions.onPickOption(options[0].id),
        Digit2: () => options[1] && actions.onPickOption(options[1].id),
        Digit3: () => options[2] && actions.onPickOption(options[2].id),
        Digit4: () => options[3] && actions.onPickOption(options[3].id),
        Digit5: () => options[4] && actions.onPickOption(options[4].id),
        Digit6: () => options[5] && actions.onPickOption(options[5].id),
      }),
      [options, actions]
    ),
    inputMode === QuizInputMode.Choice &&
      status === QuizStatus.InputOpen &&
      options.length > 0
  );

  if (!questionSlide) return null;

  const isSharedScore =
    pointsEnabled && scoringMode === QuizScoringMode.SharedScore;
  const eligibleBoxes = [...boxes]
    .filter((box) => !box.isExcluded && !box.isOffline)
    .sort((a, b) => a.id - b.id);

  const responders = isSharedScore
    ? eligibleBoxes.length > 0
      ? eligibleBoxes.map((box) => ({
          id: `box-${box.id}`,
          name: `${t("quizBoxBadgePrefix")}${box.id}`,
          color: box.color || "#6366f1",
          score: undefined as number | undefined,
        }))
      : [
          {
            id: QUIZ_SHARED_SCORE_ID,
            name: t("quizSharedBuzzAction"),
            color: "#6366f1",
            score: undefined as number | undefined,
          },
        ]
    : sessionTeams.map((team) => ({
        id: team.id,
        name: team.name,
        color: team.color,
        score: team.score as number | undefined,
      }));

  const buzzedResponder = responders.find((r) => r.id === buzzedTeamId) ?? null;
  const lockedSet = new Set(lockedOutIds);
  const canReopen = responders.some((r) => !lockedSet.has(r.id));
  const activeTargetTeamId = isSharedScore
    ? QUIZ_SHARED_SCORE_ID
    : buzzedTeamId ?? activeTeamTurnId ?? sessionTeams[0]?.id ?? null;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/60 dark:bg-zinc-900/40 p-3 space-y-2.5">
      {inputMode === QuizInputMode.BuzzerRun && (
        <>
          {questionSlide.acceptedAnswer && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-sans">
                {t("quizAcceptedAnswerHint")}
              </span>
              <span className="text-xs font-semibold text-foreground">
                {questionSlide.acceptedAnswer}
              </span>
            </div>
          )}

          {status === QuizStatus.Buzzed && buzzedResponder && (
            <div
              className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: `${buzzedResponder.color}18`,
                borderColor: `${buzzedResponder.color}66`,
              }}
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("quizBuzzerSpotlight")}
                </span>
                <span className="text-sm font-black text-foreground">
                  {buzzedResponder.name}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isSlideAdjudicated}
                  onClick={actions.onCorrect}
                  className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white dark:bg-emerald-700 dark:hover:bg-emerald-600 dark:text-white border-emerald-600/40"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t("quizCorrectBtn")}</span>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isSlideAdjudicated}
                  onClick={actions.onIncorrect}
                  className="gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  <span>{t("quizIncorrectBtn")}</span>
                </Button>
              </div>
            </div>
          )}

          {status === QuizStatus.Buzzed && !buzzedResponder && canReopen && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 p-3">
              <span className="text-xs text-muted-foreground">{t("quizWaitingForBuzz")}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={actions.onReopenInput}
                className="gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t("quizReopenInput")}</span>
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
              {t("quizFallbackControlsLabel")}
            </span>
            {!isSharedScore && responders.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border p-3">
                <p className="text-xs text-muted-foreground">{t("quizNoTeamsWarning")}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={actions.onOpenTeams}
                  className="gap-1.5 shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{t("quizOpenTeamManager")}</span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {responders.map((item) => {
                  const isLockedOut = lockedSet.has(item.id);
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={status !== QuizStatus.InputOpen || isLockedOut || isSlideAdjudicated}
                      onClick={() => actions.onBuzz(item.id)}
                      className="gap-2"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.name}</span>
                      {pointsEnabled && item.score !== undefined && (
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {item.score}
                        </Badge>
                      )}
                      {isLockedOut && <Lock className="w-3 h-3 text-red-500" />}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {inputMode === QuizInputMode.Choice && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
              {t("quizKeyboardHint")}
            </span>
            {options.filter((o) => o.isCorrect).length >= 2 && (
              <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400">
                {questionSlide.allowSingleCorrectWin
                  ? t("quizSingleCorrectWinBadge")
                  : t("quizMultiSelectHint")}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {options.map((opt, idx) => {
              const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
              const boxId = mappedOptionBoxes[opt.id];
              const color = optionColors[opt.id] ?? "#6366f1";
              const isSelected = selectedOptionIds.includes(opt.id);

              return (
                <Button
                  key={opt.id}
                  type="button"
                  variant={isSelected ? "primary" : "outline"}
                  size="md"
                  disabled={status !== QuizStatus.InputOpen}
                  onClick={() => actions.onPickOption(opt.id)}
                  className={cn(
                    "justify-start gap-2.5 text-left h-auto py-2.5",
                    isSelected &&
                      "ring-2 ring-indigo-500 border-indigo-500/60"
                  )}
                >
                  <span
                    className={cn(
                      "w-6 h-6 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 border border-black/15 dark:border-white/20",
                      isLightHexColor(color) ? "text-zinc-950" : "text-white"
                    )}
                    style={{ backgroundColor: color }}
                  >
                    {letter}
                  </span>
                  <span className="truncate flex-1">{opt.label || opt.image?.fileName || letter}</span>
                  {boxId !== undefined && (
                    <Badge variant="secondary" className="font-mono text-[10px] shrink-0">
                      {t("quizBoxBadgePrefix")}
                      {boxId}
                    </Badge>
                  )}
                  {opt.isCorrect && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </Button>
              );
            })}
          </div>

          {pointsEnabled && !isSharedScore && sessionTeams.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border p-3">
              <p className="text-xs text-muted-foreground">{t("quizNoTeamsWarning")}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={actions.onOpenTeams}
                className="gap-1.5 shrink-0"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{t("quizOpenTeamManager")}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {pointsEnabled && (isSharedScore || activeTargetTeamId) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
          {isSharedScore ? (
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-semibold text-muted-foreground font-sans">
                {t("quizSharedScoreLabel")}
              </span>
              <Badge variant="secondary" className="font-mono text-xs font-bold">
                {sharedScore} {t("quizPointValueBadge")}
              </Badge>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground font-sans">
              {t("quizPointsAdjustLabel")} (
              {sessionTeams.find((item) => item.id === activeTargetTeamId)?.name ??
                activeTargetTeamId}
              )
            </span>
          )}
          <div className="flex items-center gap-1.5 font-mono">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => actions.onAdjustScore(activeTargetTeamId, -50)}
            >
              -50
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => actions.onAdjustScore(activeTargetTeamId, 50)}
              className="gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>50</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => actions.onAdjustScore(activeTargetTeamId, 100)}
              className="gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>100</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
