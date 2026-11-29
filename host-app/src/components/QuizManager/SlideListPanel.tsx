import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  FileText,
  Film,
  HelpCircle,
  Image,
  Music,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge, Button, ConfirmDialog } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { stripRichText } from "@/lib/richText";
import { cn } from "@/lib/utils";
import type { QuizSlide } from "@/modes/types";
import { ConfirmVariant, QuizInputMode, QuizMediaKind, QuizSlideType } from "@/types/enums";

export interface SlideListPanelProps {
  slides: QuizSlide[];
  selectedSlideId: string | null;
  defaults?: {
    inputMode?: QuizInputMode;
    pointsEnabled?: boolean;
    timerEnabled?: boolean;
    points: number;
    timerSeconds: number;
  };
  onSelectSlide: (slideId: string) => void;
  onAddSlide: (type: QuizSlideType) => void;
  onMoveSlide: (slideId: string, direction: "up" | "down") => void;
  onDeleteSlide: (slideId: string) => void;
}

function getSlideMediaIcon(slide: QuizSlide) {
  const asset =
    slide.media ?? (slide.type === QuizSlideType.Question ? slide.revealMedia : undefined);
  if (!asset) return null;
  switch (asset.kind) {
    case QuizMediaKind.Video:
      return Film;
    case QuizMediaKind.Audio:
      return Music;
    default:
      return Image;
  }
}

export function SlideListPanel({
  slides,
  selectedSlideId,
  defaults,
  onSelectSlide,
  onAddSlide,
  onMoveSlide,
  onDeleteSlide,
}: SlideListPanelProps) {
  const t = useT();
  const [pendingDeleteSlideId, setPendingDeleteSlideId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3 min-h-0 flex-1">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onAddSlide(QuizSlideType.Info)}
          className="flex-1 gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>{t("quizAddInfoSlide")}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onAddSlide(QuizSlideType.Question)}
          className="flex-1 gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>{t("quizAddQuestionSlide")}</span>
        </Button>
      </div>

      {slides.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground font-sans">
          {t("quizEmptySlidesHint")}
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-72 lg:max-h-none lg:flex-1 min-h-0 pr-1 custom-scrollbar">
          {slides.map((slide, idx) => {
            const isSelected = slide.id === selectedSlideId;
            const primaryText =
              slide.type === QuizSlideType.Info
                ? slide.title || t("quizUntitledSlide")
                : slide.prompt || t("quizUntitledSlide");

            let secondaryText = "";
            if (slide.type === QuizSlideType.Info) {
              secondaryText = stripRichText(slide.body ?? "");
            } else if (
              defaults?.inputMode !== QuizInputMode.BuzzerRun &&
              slide.options &&
              slide.options.length > 0
            ) {
              const correctLabels = slide.options
                .filter((opt) => opt.isCorrect && (opt.label ?? "").trim())
                .map((opt) => (opt.label ?? "").trim());
              secondaryText =
                correctLabels.length > 0
                  ? `${t("quizOptionCorrect")}: ${correctLabels.join(", ")}`
                  : slide.options
                      .map((opt) => (opt.label ?? "").trim())
                      .filter(Boolean)
                      .join(" / ");
            } else if (slide.acceptedAnswer?.trim()) {
              secondaryText = `${t("quizAcceptedAnswerHint")}: ${slide.acceptedAnswer.trim()}`;
            }

            const questionPoints =
              slide.type === QuizSlideType.Question && defaults?.pointsEnabled !== false
                ? slide.points ?? defaults?.points
                : undefined;
            const questionTimerSec =
              slide.type === QuizSlideType.Question && defaults?.timerEnabled !== false
                ? slide.timerSeconds ?? defaults?.timerSeconds
                : undefined;
            const MediaIcon = getSlideMediaIcon(slide);

            return (
              <div
                key={slide.id}
                className={cn(
                  "rounded-xl border p-2 flex flex-col gap-1 transition-colors",
                  isSelected
                    ? "border-indigo-500/60 bg-indigo-500/10"
                    : "border-border/70 bg-card/50 hover:border-border"
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="font-mono text-[11px] font-semibold text-muted-foreground shrink-0 pl-1">
                      {idx + 1}.
                    </span>
                    {slide.type === QuizSlideType.Info ? (
                      <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    ) : (
                      <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    )}
                    <Badge variant="secondary" className="text-[10px] shrink-0">
                      {slide.type === QuizSlideType.Info
                        ? t("quizInfoSlideBadge")
                        : t("quizQuestionSlideBadge")}
                    </Badge>
                    {questionPoints !== undefined && (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-mono shrink-0 border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                      >
                        {questionPoints} {t("quizPointValueBadge")}
                      </Badge>
                    )}
                    {questionTimerSec !== undefined && questionTimerSec > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-muted-foreground shrink-0">
                        <Clock className="w-3 h-3" />
                        <span>
                          {questionTimerSec}
                          {t("quizSecondsShort")}
                        </span>
                      </span>
                    )}
                    {MediaIcon && (
                      <MediaIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      onClick={() => onMoveSlide(slide.id, "up")}
                      aria-label={t("quizSlideMoveUp")}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === slides.length - 1}
                      onClick={() => onMoveSlide(slide.id, "down")}
                      aria-label={t("quizSlideMoveDown")}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => setPendingDeleteSlideId(slide.id)}
                      aria-label={t("quizSlideDelete")}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelectSlide(slide.id)}
                  className="w-full h-auto min-h-11 justify-start items-start flex-col gap-0.5 px-2 py-1.5 whitespace-normal text-left hover:bg-indigo-500/10"
                >
                  <span className="text-xs font-semibold text-foreground leading-snug line-clamp-2 w-full">
                    {primaryText}
                  </span>
                  {secondaryText && (
                    <span className="text-[11px] font-normal text-muted-foreground leading-snug line-clamp-1 w-full">
                      {secondaryText}
                    </span>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingDeleteSlideId !== null}
        onClose={() => setPendingDeleteSlideId(null)}
        onConfirm={() => {
          if (pendingDeleteSlideId) {
            onDeleteSlide(pendingDeleteSlideId);
          }
          setPendingDeleteSlideId(null);
        }}
        title={t("quizSlideDelete")}
        description={t("quizSlideDeleteConfirm")}
        confirmLabel={t("quizSlideDelete")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </div>
  );
}
