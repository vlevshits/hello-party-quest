import { Button, Field } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { TranslationKey } from "@/hooks/useI18n";
import { cn } from "@/lib/utils";
import { QuizSlideLayout } from "@/types/enums";

export interface SlideLayoutPickerProps {
  label: string;
  value?: QuizSlideLayout;
  onChange: (layout: QuizSlideLayout | undefined) => void;
  allowInheritDefault?: boolean;
  inheritedLayout?: QuizSlideLayout;
}

const LAYOUT_LABEL_KEYS: Record<QuizSlideLayout, TranslationKey> = {
  [QuizSlideLayout.ClassicTop]: "quizLayoutClassicTop",
  [QuizSlideLayout.TopSingleRow]: "quizLayoutTopSingleRow",
  [QuizSlideLayout.SplitLeft]: "quizLayoutSplitLeft",
  [QuizSlideLayout.SplitMediaLeft]: "quizLayoutSplitMediaLeft",
  [QuizSlideLayout.StackedList]: "quizLayoutStackedList",
  [QuizSlideLayout.MediaHero]: "quizLayoutMediaHero",
};

const LAYOUT_ORDER: QuizSlideLayout[] = [
  QuizSlideLayout.ClassicTop,
  QuizSlideLayout.TopSingleRow,
  QuizSlideLayout.SplitLeft,
  QuizSlideLayout.SplitMediaLeft,
  QuizSlideLayout.StackedList,
  QuizSlideLayout.MediaHero,
];

function LayoutWireframe({ preset }: { preset: QuizSlideLayout }) {
  switch (preset) {
    case QuizSlideLayout.ClassicTop:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 flex flex-col gap-1">
          <div className="h-2 w-3/4 mx-auto rounded-sm bg-indigo-500/60" />
          <div className="flex-1 grid grid-cols-2 gap-1">
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
          </div>
        </div>
      );
    case QuizSlideLayout.TopSingleRow:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 flex flex-col gap-1">
          <div className="h-2.5 w-3/4 mx-auto rounded-sm bg-indigo-500/60" />
          <div className="flex-1 grid grid-cols-4 gap-1">
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
          </div>
        </div>
      );
    case QuizSlideLayout.SplitLeft:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 grid grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-1">
            <div className="h-2 w-full rounded-sm bg-indigo-500/60" />
            <div className="flex-1 rounded-sm bg-indigo-500/30" />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex-1 rounded-sm bg-foreground/25" />
            <div className="flex-1 rounded-sm bg-foreground/25" />
            <div className="flex-1 rounded-sm bg-foreground/25" />
          </div>
        </div>
      );
    case QuizSlideLayout.SplitMediaLeft:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 grid grid-cols-2 gap-1.5">
          <div className="rounded-sm bg-indigo-500/45" />
          <div className="flex flex-col gap-1">
            <div className="h-2 w-full rounded-sm bg-indigo-500/60" />
            <div className="flex-1 rounded-sm bg-foreground/25" />
            <div className="flex-1 rounded-sm bg-foreground/25" />
          </div>
        </div>
      );
    case QuizSlideLayout.StackedList:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 flex flex-col items-center gap-0.5">
          <div className="h-1.5 w-3/4 rounded-sm bg-indigo-500/60" />
          <div className="flex-1 w-4/5 rounded-sm bg-foreground/25" />
          <div className="flex-1 w-4/5 rounded-sm bg-foreground/25" />
          <div className="flex-1 w-4/5 rounded-sm bg-foreground/25" />
        </div>
      );
    case QuizSlideLayout.MediaHero:
      return (
        <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 p-1.5 flex flex-col gap-1">
          <div className="h-1.5 w-1/2 mx-auto rounded-sm bg-indigo-500/60" />
          <div className="flex-1 w-4/5 mx-auto rounded-sm bg-indigo-500/40" />
          <div className="h-1.5 grid grid-cols-4 gap-1">
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
            <div className="rounded-sm bg-foreground/25" />
          </div>
        </div>
      );
  }
}

export function SlideLayoutPicker({
  label,
  value,
  onChange,
  allowInheritDefault = false,
  inheritedLayout = QuizSlideLayout.ClassicTop,
}: SlideLayoutPickerProps) {
  const t = useT();
  const effectiveSelected = allowInheritDefault
    ? value
    : value ?? QuizSlideLayout.ClassicTop;

  return (
    <Field label={label}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {allowInheritDefault && (
          <Button
            type="button"
            variant="outline"
            aria-pressed={effectiveSelected === undefined}
            aria-label={t("quizLayoutInheritDefault")}
            onClick={() => onChange(undefined)}
            className={cn(
              "h-auto min-h-11 p-2 flex-col items-stretch justify-start gap-1.5 whitespace-normal text-left",
              effectiveSelected === undefined
                ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50 text-foreground"
                : "border-border/80 bg-card/60 text-muted-foreground"
            )}
          >
            <LayoutWireframe preset={inheritedLayout} />
            <span className="text-[11px] font-semibold leading-tight text-center">
              {t("quizLayoutInheritDefault")}
            </span>
          </Button>
        )}

        {LAYOUT_ORDER.map((preset) => {
          const presetLabel = t(LAYOUT_LABEL_KEYS[preset]);
          const isSelected = effectiveSelected === preset;
          return (
            <Button
              key={preset}
              type="button"
              variant="outline"
              aria-pressed={isSelected}
              aria-label={presetLabel}
              onClick={() => onChange(preset)}
              className={cn(
                "h-auto min-h-11 p-2 flex-col items-stretch justify-start gap-1.5 whitespace-normal text-left",
                isSelected
                  ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50 text-foreground"
                  : "border-border/80 bg-card/60 text-muted-foreground"
              )}
            >
              <LayoutWireframe preset={preset} />
              <span className="text-[11px] font-semibold leading-tight text-center">
                {presetLabel}
              </span>
            </Button>
          );
        })}
      </div>
    </Field>
  );
}
