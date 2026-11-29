import { useEffect, useMemo, useRef, useState } from "react";
import { PresenterView } from "@/components/modes/quiz/presenter-view";
import { SegmentedControl } from "@/components/ui";
import { DEFAULT_PALETTE_ID } from "@/constants";
import { useT } from "@/contexts/I18nContext";
import { getDistinctPaletteColors } from "@/data/palettes";
import { buildOptionColors, useResolvedQuizMedia } from "@/modes/quiz";
import type { QuizMediaAsset, QuizSlide, QuizSyncState } from "@/modes/types";
import {
  QuizFontFamily,
  QuizInputMode,
  QuizMediaTrack,
  QuizScoringMode,
  QuizSlideLayout,
  QuizSlideType,
  QuizStatus,
} from "@/types/enums";

export interface SlidePreviewStageProps {
  slide: QuizSlide;
  slideIndex: number;
  totalSlides: number;
  inputMode: QuizInputMode;
  programContext?: {
    title: string;
    scoringMode: QuizScoringMode;
    pointsEnabled: boolean;
    timerEnabled: boolean;
    hideOptionsUntilInputOpen: boolean;
    defaultPoints: number;
    defaultTimerSeconds: number;
    defaultBackground?: QuizMediaAsset;
    defaultLayout?: QuizSlideLayout;
    defaultFont?: QuizFontFamily;
  };
}

type PreviewQuestionStage =
  | QuizStatus.ShowQuestion
  | QuizStatus.InputOpen
  | QuizStatus.RevealAnswer;

export function SlidePreviewStage({
  slide,
  slideIndex,
  totalSlides,
  inputMode,
  programContext,
}: SlidePreviewStageProps) {
  const t = useT();
  const [questionStage, setQuestionStage] = useState<PreviewQuestionStage>(
    QuizStatus.InputOpen
  );
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const updateWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) setFrameWidth(nextWidth);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entryWidth = entries[0]?.contentRect.width;
      if (entryWidth && entryWidth > 0) {
        setFrameWidth(entryWidth);
      } else {
        updateWidth();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = frameWidth > 0 ? frameWidth / 1280 : 0.375;

  const effectiveBackground =
    slide.background ?? programContext?.defaultBackground ?? null;
  const previewBgSrc = useResolvedQuizMedia(effectiveBackground);

  const previewSyncState: QuizSyncState = useMemo(() => {
    const palette = getDistinctPaletteColors(DEFAULT_PALETTE_ID);
    const isQuestion = slide.type === QuizSlideType.Question;
    const status = isQuestion ? questionStage : QuizStatus.InfoSlide;
    const options = isQuestion ? slide.options ?? [] : [];
    const mappedOptionBoxes: Record<string, number> = {};
    options.forEach((opt, idx) => {
      mappedOptionBoxes[opt.id] = idx + 1;
    });
    const optionColors = buildOptionColors(options, palette);

    const hideOptions = programContext?.hideOptionsUntilInputOpen ?? false;
    const optionsVisible =
      isQuestion && (!hideOptions || questionStage !== QuizStatus.ShowQuestion);

    const pointsEnabled = programContext?.pointsEnabled ?? true;
    const timerEnabled = programContext?.timerEnabled ?? true;
    const timerSec =
      isQuestion && timerEnabled
        ? slide.timerSeconds ?? programContext?.defaultTimerSeconds ?? 0
        : 0;
    const timerDurationMs = Math.max(0, Math.min(300, timerSec)) * 1000;

    const selectedOptionIds =
      isQuestion && questionStage === QuizStatus.RevealAnswer
        ? options.filter((opt) => opt.isCorrect).map((opt) => opt.id)
        : [];

    const useRevealMedia =
      isQuestion && questionStage === QuizStatus.RevealAnswer && Boolean(slide.revealMedia);

    return {
      programId: "preview",
      programTitle: programContext?.title ?? "",
      inputMode,
      scoringMode: programContext?.scoringMode ?? QuizScoringMode.Teams,
      pointsEnabled,
      timerEnabled,
      sharedScore:
        isQuestion && pointsEnabled
          ? slide.points ?? programContext?.defaultPoints ?? 0
          : 0,
      status,
      slideIndex,
      totalSlides,
      currentSlide: slide,
      backgroundAsset: effectiveBackground,
      slideLayout:
        slide.layout ??
        programContext?.defaultLayout ??
        QuizSlideLayout.ClassicTop,
      slideFont:
        slide.font ??
        programContext?.defaultFont ??
        QuizFontFamily.System,
      optionsVisible,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds,
      buzzedTeamId: null,
      lockedOutIds: [],
      timerDurationMs,
      timerRemainingMs: timerDurationMs,
      timerAnchorAt: null,
      playback: {
        track: useRevealMedia ? QuizMediaTrack.Reveal : QuizMediaTrack.Question,
        assetId: useRevealMedia
          ? slide.revealMedia?.id ?? null
          : slide.media?.id ?? null,
        isPlaying: false,
        positionSec: 0,
        anchorEpochMs: 0,
        playbackRate: 1,
        commandSeq: 0,
      },
      showLeaderboard: false,
      isLastSlideCorrect:
        isQuestion && questionStage === QuizStatus.RevealAnswer ? true : null,
      podiumEntries: [],
    };
  }, [slide, slideIndex, totalSlides, inputMode, programContext, questionStage, effectiveBackground]);

  return (
    <div className="space-y-3">
      {slide.type === QuizSlideType.Question && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
            {t("quizPreviewStageLabel")}
          </span>
          <SegmentedControl
            size="md"
            value={questionStage}
            onChange={(next) => setQuestionStage(next as PreviewQuestionStage)}
            options={[
              { value: QuizStatus.ShowQuestion, label: t("quizStatusShowQuestion") },
              { value: QuizStatus.InputOpen, label: t("quizStatusInputOpen") },
              { value: QuizStatus.RevealAnswer, label: t("quizStatusRevealAnswer") },
            ]}
          />
        </div>
      )}

      <div
        ref={frameRef}
        data-testid="quiz-preview-stage"
        style={
          previewBgSrc
            ? {
                backgroundImage: `url("${previewBgSrc}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : undefined
        }
        className="aspect-[4/3] w-full rounded-2xl border border-indigo-500/35 bg-background dark:bg-zinc-950 relative overflow-hidden shadow-inner"
      >
        {previewBgSrc ? (
          <div className="absolute inset-0 bg-background/70 dark:bg-black/60 backdrop-blur-[2px] pointer-events-none" />
        ) : (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-[35%] -left-[15%] w-[70%] h-[70%] rounded-full bg-indigo-500/10 blur-[80px]" />
            <div className="absolute -bottom-[25%] -right-[10%] w-[55%] h-[60%] rounded-full bg-sky-500/10 blur-[80px]" />
          </div>
        )}
        <div
          style={{
            width: 1280,
            height: 960,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          className="absolute top-0 left-0 z-10 flex flex-col items-center justify-center p-8 overflow-y-auto"
        >
          <PresenterView quizState={previewSyncState} />
        </div>
      </div>
    </div>
  );
}
