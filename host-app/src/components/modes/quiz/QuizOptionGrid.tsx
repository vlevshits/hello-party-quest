import { CheckCircle2, EyeOff, XCircle } from "lucide-react";
import { Badge } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { isLightHexColor } from "@/data/palettes";
import { cn } from "@/lib/utils";
import { useResolvedQuizMedia } from "@/modes/quiz";
import type { QuizOption } from "@/modes/types";
import { QuizSlideLayout, QuizStatus } from "@/types/enums";

export interface QuizOptionGridProps {
  options: QuizOption[];
  optionsVisible: boolean;
  status: QuizStatus;
  optionColors: Record<string, string>;
  mappedOptionBoxes: Record<string, number>;
  selectedOptionIds: string[];
  layout?: QuizSlideLayout;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

type OptionCardVariant = "default" | "vertical" | "compact";

interface QuizOptionCardProps {
  option: QuizOption;
  letter: string;
  color: string;
  boxId?: number;
  isSelected: boolean;
  isReveal: boolean;
  spanClass?: string;
  cardVariant?: OptionCardVariant;
}

function QuizOptionCard({
  option,
  letter,
  color,
  boxId,
  isSelected,
  isReveal,
  spanClass,
  cardVariant = "default",
}: QuizOptionCardProps) {
  const t = useT();
  const imageSrc = useResolvedQuizMedia(option.image);

  const isCorrectReveal = isReveal && option.isCorrect;
  const isWrongChosenReveal = isReveal && isSelected && !option.isCorrect;
  const isUnselectedDistractor = isReveal && !option.isCorrect && !isSelected;

  const layoutClasses =
    cardVariant === "vertical"
      ? "flex-col items-center text-center p-3.5 gap-2.5"
      : cardVariant === "compact"
        ? "items-center p-3 gap-3"
        : "items-center p-4 gap-4";

  return (
    <div
      className={cn(
        "rounded-2xl border flex backdrop-blur-md transition-all duration-300 shadow-lg",
        layoutClasses,
        spanClass,
        isCorrectReveal
          ? "border-emerald-500 bg-emerald-500/20 ring-2 ring-emerald-500/60 shadow-emerald-500/20"
          : isWrongChosenReveal
            ? "border-red-500 bg-red-500/20 ring-2 ring-red-500/50 shadow-red-500/15"
            : isSelected
              ? "border-indigo-500 bg-indigo-500/20 ring-2 ring-indigo-500/60 shadow-indigo-500/20 scale-[1.01]"
              : "border-border/80 bg-card/75 dark:bg-zinc-900/60",
        isUnselectedDistractor && "opacity-55"
      )}
    >
      <div
        className={cn(
          "w-11 h-11 rounded-xl font-mono text-lg font-black flex items-center justify-center shrink-0 shadow-md border border-black/15 dark:border-white/20",
          isLightHexColor(color) ? "text-zinc-950" : "text-white"
        )}
        style={{ backgroundColor: color }}
      >
        {letter}
      </div>

      <div
        className={cn(
          "flex-1 min-w-0 flex flex-col gap-2",
          cardVariant === "vertical" && "items-center"
        )}
      >
        {imageSrc && (
          <img
            src={imageSrc}
            alt={option.label || letter}
            className="max-h-28 w-auto max-w-full rounded-xl object-contain"
          />
        )}
        {option.label && (
          <span
            className={cn(
              "font-bold text-foreground leading-snug break-words",
              cardVariant === "compact" ? "text-base md:text-lg" : "text-lg md:text-xl"
            )}
          >
            {option.label}
          </span>
        )}
      </div>

      {(boxId !== undefined || isCorrectReveal || isWrongChosenReveal) && (
        <div className="flex items-center gap-2 shrink-0">
          {boxId !== undefined && !isReveal && (
            <Badge variant="secondary" className="font-mono text-xs">
              {t("quizBoxBadgePrefix")}
              {boxId}
            </Badge>
          )}
          {isCorrectReveal && (
            <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          )}
          {isWrongChosenReveal && (
            <XCircle className="w-7 h-7 text-red-600 dark:text-red-400" />
          )}
        </div>
      )}
    </div>
  );
}

function resolveGridColsClass(layout: QuizSlideLayout, count: number): string {
  switch (layout) {
    case QuizSlideLayout.TopSingleRow:
      if (count <= 2) return "grid-cols-2";
      if (count === 3) return "grid-cols-3";
      if (count === 4) return "grid-cols-2 md:grid-cols-4";
      if (count === 5) return "grid-cols-2 md:grid-cols-5";
      return "grid-cols-2 md:grid-cols-6";
    case QuizSlideLayout.SplitLeft:
    case QuizSlideLayout.SplitMediaLeft:
      return count <= 4 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2";
    case QuizSlideLayout.StackedList:
      return "grid-cols-1 max-w-3xl mx-auto";
    case QuizSlideLayout.MediaHero:
      if (count <= 2) return "grid-cols-2";
      if (count === 3) return "grid-cols-3";
      if (count === 4) return "grid-cols-2 md:grid-cols-4";
      return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3";
    case QuizSlideLayout.ClassicTop:
    default:
      if (count === 3) return "grid-cols-1 md:grid-cols-3";
      if (count === 5) return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-6";
      if (count <= 4) return "grid-cols-1 md:grid-cols-2";
      return "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";
  }
}

export function QuizOptionGrid({
  options,
  optionsVisible,
  status,
  optionColors,
  mappedOptionBoxes,
  selectedOptionIds,
  layout = QuizSlideLayout.ClassicTop,
}: QuizOptionGridProps) {
  const t = useT();

  if (options.length === 0) return null;

  if (!optionsVisible) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 px-6 py-4 flex items-center gap-2.5 text-muted-foreground">
        <EyeOff className="w-5 h-5" />
        <span className="text-sm font-sans">{t("quizOptionsHiddenHint")}</span>
      </div>
    );
  }

  const isReveal = status === QuizStatus.RevealAnswer;
  const gridColsClass = resolveGridColsClass(layout, options.length);
  const cardVariant: OptionCardVariant =
    layout === QuizSlideLayout.TopSingleRow && options.length >= 3
      ? "vertical"
      : layout === QuizSlideLayout.MediaHero
        ? "compact"
        : "default";

  return (
    <div className={cn("grid gap-3.5 w-full max-w-5xl", gridColsClass)}>
      {options.map((opt, idx) => {
        const spanClass =
          layout === QuizSlideLayout.ClassicTop && options.length === 5
            ? idx < 3
              ? "lg:col-span-2"
              : idx === 3
                ? "lg:col-span-3"
                : "sm:col-span-2 lg:col-span-3"
            : undefined;
        return (
          <QuizOptionCard
            key={opt.id}
            option={opt}
            letter={OPTION_LETTERS[idx] ?? String(idx + 1)}
            color={optionColors[opt.id] ?? "#6366f1"}
            boxId={mappedOptionBoxes[opt.id]}
            isSelected={selectedOptionIds.includes(opt.id)}
            isReveal={isReveal}
            spanClass={spanClass}
            cardVariant={cardVariant}
          />
        );
      })}
    </div>
  );
}
