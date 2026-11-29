import { useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  Play,
  Radio,
  RotateCcw,
} from "lucide-react";
import { Alert, AlertDescription, Badge, Button, ConfirmDialog } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { stripRichText } from "@/lib/richText";
import { cn } from "@/lib/utils";
import type { QuizSlide } from "@/modes/types";
import { ConfirmVariant, QuizInputMode, QuizSlideType, QuizStatus } from "@/types/enums";

export interface QuizStagePanelProps {
  status: QuizStatus;
  inputMode: QuizInputMode;
  slides: QuizSlide[];
  slideIndex: number;
  isInsufficientBoxes: boolean;
  isMultiSelectChoice: boolean;
  setupGuard?: {
    isMappingIncomplete: boolean;
    hasTeams: boolean;
    hasEligibleBoxes: boolean;
  };
  actions: {
    onStartQuiz: () => void;
    onOpenInput: () => void;
    onRevealAnswer: () => void;
    onNextSlide: () => void;
    onPrevSlide: () => void;
    onGoToSlide: (index: number) => void;
    onResetQuiz: () => void;
    onAutoAssignBoxes?: () => void;
    onOpenTeams?: () => void;
  };
}

function getStatusLabelKey(status: QuizStatus) {
  switch (status) {
    case QuizStatus.InfoSlide:
      return "quizStatusInfoSlide";
    case QuizStatus.ShowQuestion:
      return "quizStatusShowQuestion";
    case QuizStatus.InputOpen:
      return "quizStatusInputOpen";
    case QuizStatus.Buzzed:
      return "quizStatusBuzzed";
    case QuizStatus.LockedIn:
      return "quizStatusLockedIn";
    case QuizStatus.TimeUp:
      return "quizStatusTimeUp";
    case QuizStatus.RevealAnswer:
      return "quizStatusRevealAnswer";
    case QuizStatus.Finished:
      return "quizStatusFinished";
    default:
      return "quizStatusIdle";
  }
}

export function QuizStagePanel({
  status,
  inputMode,
  slides,
  slideIndex,
  isInsufficientBoxes,
  isMultiSelectChoice,
  setupGuard,
  actions,
}: QuizStagePanelProps) {
  const t = useT();
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const totalSlides = slides.length;
  const isLastSlide = totalSlides > 0 && slideIndex >= totalSlides - 1;
  const currentSlide = slides[slideIndex] ?? null;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/60 dark:bg-zinc-900/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
            {inputMode === QuizInputMode.BuzzerRun
              ? t("quizInputBuzzerRun")
              : t("quizInputChoice")}
          </Badge>
          <Badge variant="secondary" className="font-mono">
            {t(getStatusLabelKey(status))}
          </Badge>
          {totalSlides > 0 && status !== QuizStatus.Idle && status !== QuizStatus.Finished && (
            <span className="text-xs font-mono text-muted-foreground">
              {t("quizSlideLabel")} {slideIndex + 1} / {totalSlides}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {status !== QuizStatus.Idle && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setIsResetConfirmOpen(true)}
              className="gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("quizResetDeck")}</span>
            </Button>
          )}
        </div>
      </div>

      {status === QuizStatus.Idle && (
        <div className="space-y-2.5">
          {setupGuard?.isMappingIncomplete && (
            <Alert variant="warning">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span>
                  {setupGuard.hasTeams
                    ? t("quizBuzzerAssignBoxesWarning")
                    : t("quizNoTeamsWarning")}
                </span>
                {setupGuard.hasTeams && setupGuard.hasEligibleBoxes && actions.onAutoAssignBoxes && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={actions.onAutoAssignBoxes}
                    className="shrink-0"
                  >
                    {t("autoAssign")}
                  </Button>
                )}
                {!setupGuard.hasTeams && actions.onOpenTeams && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={actions.onOpenTeams}
                    className="shrink-0"
                  >
                    {t("quizOpenTeamManager")}
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground font-sans">{t("quizAwaitingStartHint")}</p>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={totalSlides === 0 || Boolean(setupGuard?.isMappingIncomplete)}
              onClick={actions.onStartQuiz}
              className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
            >
              <Play className="w-4 h-4" />
              <span>{t("quizStartDeck")}</span>
            </Button>
          </div>
        </div>
      )}

      {status !== QuizStatus.Idle &&
        status !== QuizStatus.Finished &&
        currentSlide && (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 px-3.5 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5">
              {currentSlide.type === QuizSlideType.Info ? (
                <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              ) : (
                <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              )}
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-sans">
                {currentSlide.type === QuizSlideType.Info
                  ? t("quizInfoSlideBadge")
                  : t("quizQuestionSlideBadge")}
              </span>
            </div>
            <p className="text-sm font-bold text-foreground leading-snug">
              {currentSlide.type === QuizSlideType.Info
                ? currentSlide.title || t("quizUntitledSlide")
                : currentSlide.prompt || t("quizUntitledSlide")}
            </p>
            {currentSlide.type === QuizSlideType.Info &&
              stripRichText(currentSlide.body ?? "") && (
                <p className="text-xs text-muted-foreground font-sans line-clamp-2 leading-relaxed">
                  {stripRichText(currentSlide.body ?? "")}
                </p>
              )}
          </div>
        )}

      {status !== QuizStatus.Idle && status !== QuizStatus.Finished && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={slideIndex <= 0}
            onClick={actions.onPrevSlide}
            className="gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t("quizPrevSlide")}</span>
          </Button>

          {status === QuizStatus.ShowQuestion && (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={actions.onOpenInput}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
            >
              <Radio className="w-4 h-4" />
              <span>{t("quizOpenInput")}</span>
            </Button>
          )}

          {(status === QuizStatus.ShowQuestion ||
            status === QuizStatus.InputOpen ||
            status === QuizStatus.Buzzed ||
            status === QuizStatus.LockedIn ||
            status === QuizStatus.TimeUp) && (
            <Button
              type="button"
              variant={status === QuizStatus.InputOpen && isMultiSelectChoice ? "primary" : "secondary"}
              size="md"
              onClick={actions.onRevealAnswer}
              className={cn(
                "gap-1.5",
                status === QuizStatus.InputOpen &&
                  isMultiSelectChoice &&
                  "bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
              )}
            >
              {status === QuizStatus.InputOpen && isMultiSelectChoice ? (
                <Lock className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              <span>
                {status === QuizStatus.InputOpen && isMultiSelectChoice
                  ? t("quizLockAndReveal")
                  : t("quizRevealAnswer")}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant={
              status === QuizStatus.InfoSlide || status === QuizStatus.RevealAnswer
                ? "primary"
                : "outline"
            }
            size="md"
            onClick={actions.onNextSlide}
            className={cn(
              "gap-1.5 ml-auto",
              (status === QuizStatus.InfoSlide || status === QuizStatus.RevealAnswer) &&
                "bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
            )}
          >
            <span>{isLastSlide ? t("quizFinishDeck") : t("quizNextSlide")}</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      )}

      {inputMode === QuizInputMode.Choice &&
        currentSlide?.type === QuizSlideType.Question &&
        isInsufficientBoxes && (
          <Alert variant="warning">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>{t("quizInsufficientBoxesWarning")}</AlertDescription>
          </Alert>
        )}

      {totalSlides > 0 && (
        <div className="space-y-1.5 pt-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
            {t("quizSlideNavigator")}
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
            {slides.map((slide, idx) => {
              const isCurrent =
                status !== QuizStatus.Idle &&
                status !== QuizStatus.Finished &&
                idx === slideIndex;
              const slideTitle =
                slide.type === QuizSlideType.Info
                  ? slide.title || t("quizUntitledSlide")
                  : slide.prompt || t("quizUntitledSlide");
              return (
                <Button
                  key={slide.id}
                  type="button"
                  title={slideTitle}
                  aria-label={`${t("quizSlideLabel")} ${idx + 1}: ${slideTitle}`}
                  aria-current={isCurrent ? "step" : undefined}
                  variant={isCurrent ? "primary" : "outline"}
                  size="sm"
                  onClick={() => actions.onGoToSlide(idx)}
                  className={cn(
                    "shrink-0 gap-1.5 font-mono",
                    isCurrent &&
                      "bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
                  )}
                >
                  {slide.type === QuizSlideType.Info ? (
                    <FileText className="w-3.5 h-3.5" />
                  ) : (
                    <HelpCircle className="w-3.5 h-3.5" />
                  )}
                  <span>{idx + 1}</span>
                </Button>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={() => {
          setIsResetConfirmOpen(false);
          actions.onResetQuiz();
        }}
        title={t("quizResetConfirmTitle")}
        description={t("quizResetConfirmDesc")}
        confirmLabel={t("quizResetDeck")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </div>
  );
}
