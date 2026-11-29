import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Input } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { QuizOption } from "@/modes/types";
import { generateQuizId } from "@/services/quizMedia";
import { QuizMediaKind } from "@/types/enums";
import { QuizMediaPicker } from "./QuizMediaPicker";

export interface OptionBuilderProps {
  programId: string;
  options: QuizOption[];
  onChange: (options: QuizOption[]) => void;
  onAssetUploaded?: (assetId: string) => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export function OptionBuilder({
  programId,
  options,
  onChange,
  onAssetUploaded,
}: OptionBuilderProps) {
  const t = useT();

  const handleAddOption = () => {
    if (options.length >= 6) return;
    onChange([
      ...options,
      {
        id: generateQuizId("opt"),
        label: "",
        isCorrect: false,
      },
    ]);
  };

  const handleRemoveOption = (optionId: string) => {
    if (options.length <= 2) return;
    onChange(options.filter((opt) => opt.id !== optionId));
  };

  const handleUpdateOption = (optionId: string, partial: Partial<QuizOption>) => {
    onChange(
      options.map((opt) => (opt.id === optionId ? { ...opt, ...partial } : opt))
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
          {t("quizOptionsLabel")}
        </span>
        {options.length < 6 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddOption}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t("quizAddOption")}</span>
          </Button>
        )}
      </div>

      <div className="space-y-2.5">
        {options.map((opt, idx) => {
          const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
          return (
            <div
              key={opt.id}
              className="rounded-xl border border-border/80 bg-card/50 p-3 space-y-2"
            >
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <span className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  {letter}
                </span>

                <Input
                  value={opt.label ?? ""}
                  onChange={(e) =>
                    handleUpdateOption(opt.id, { label: e.target.value })
                  }
                  placeholder={t("quizOptionPlaceholder")}
                  aria-label={`${t("quizOptionLabel")} ${letter}`}
                  className="flex-1 min-w-[140px]"
                />

                <Checkbox
                  checked={opt.isCorrect}
                  onChange={(e) =>
                    handleUpdateOption(opt.id, { isCorrect: e.target.checked })
                  }
                  label={t("quizOptionCorrect")}
                />

                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  disabled={options.length <= 2}
                  onClick={() => handleRemoveOption(opt.id)}
                  aria-label={t("quizRemoveOption")}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>

              <QuizMediaPicker
                key={`${opt.id}-image`}
                programId={programId}
                asset={opt.image}
                label={t("quizOptionImage")}
                allowedKinds={[QuizMediaKind.Image]}
                onChange={(image) => handleUpdateOption(opt.id, { image })}
                onAssetUploaded={onAssetUploaded}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
