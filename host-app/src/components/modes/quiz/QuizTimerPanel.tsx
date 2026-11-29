import { Clock, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { Badge, Button, Progress } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { cn } from "@/lib/utils";
import { QuizStatus } from "@/types/enums";

export interface QuizTimerPanelState {
  status: QuizStatus;
  timerEnabled: boolean;
  timerDurationMs: number;
  displayRemainingMs: number;
  isTimerRunning: boolean;
}

export interface QuizTimerPanelActions {
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onAddSeconds: (seconds: number) => void;
  onReopenInput: () => void;
}

export interface QuizTimerPanelProps {
  timer: QuizTimerPanelState;
  actions: QuizTimerPanelActions;
}

function formatCountdown(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function QuizTimerPanel({ timer, actions }: QuizTimerPanelProps) {
  const { status, timerEnabled, timerDurationMs, displayRemainingMs, isTimerRunning } =
    timer;
  const {
    onPauseTimer,
    onResumeTimer,
    onResetTimer,
    onAddSeconds,
    onReopenInput,
  } = actions;
  const t = useT();

  if (!timerEnabled || (timerDurationMs <= 0 && status !== QuizStatus.TimeUp)) {
    return null;
  }

  const pct =
    timerDurationMs > 0
      ? Math.max(0, Math.min(100, (displayRemainingMs / timerDurationMs) * 100))
      : 0;
  const isCritical = displayRemainingMs > 0 && displayRemainingMs <= 5000;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/60 dark:bg-zinc-900/40 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock
            className={cn(
              "w-4 h-4",
              status === QuizStatus.TimeUp || isCritical
                ? "text-red-600 dark:text-red-400"
                : "text-indigo-600 dark:text-indigo-400"
            )}
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
            {t("quizCountdownLabel")}
          </span>
          <span
            className={cn(
              "text-lg font-mono font-bold tabular-nums",
              status === QuizStatus.TimeUp || isCritical
                ? "text-red-600 dark:text-red-400"
                : "text-foreground"
            )}
          >
            {formatCountdown(displayRemainingMs)}
          </span>
          {status === QuizStatus.TimeUp && (
            <Badge variant="destructive">{t("quizStatusTimeUp")}</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status === QuizStatus.InputOpen && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={isTimerRunning ? onPauseTimer : onResumeTimer}
              className="gap-1.5"
            >
              {isTimerRunning ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {isTimerRunning ? t("quizTimerPause") : t("quizTimerResume")}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetTimer}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t("quizTimerReset")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAddSeconds(5)}
            className="gap-1 font-mono"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t("quizAddTime5s")}</span>
          </Button>

          {status === QuizStatus.TimeUp && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                onAddSeconds(5);
                onReopenInput();
              }}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:text-white border-indigo-500/50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t("quizReopenInput")}</span>
            </Button>
          )}
        </div>
      </div>

      <Progress value={pct} className="h-2" />
    </div>
  );
}
