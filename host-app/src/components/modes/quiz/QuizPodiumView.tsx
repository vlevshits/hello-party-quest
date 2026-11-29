import { Award, Medal, Trophy } from "lucide-react";
import { Badge } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { isLightHexColor } from "@/data/palettes";
import { cn } from "@/lib/utils";
import type { QuizLeaderboardEntry } from "@/modes/types";

export interface QuizPodiumViewProps {
  programTitle: string;
  entries: QuizLeaderboardEntry[];
}

export function QuizPodiumView({ programTitle, entries }: QuizPodiumViewProps) {
  const t = useT();
  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);
  const hasRest = rest.length > 0;

  return (
    <div className="w-full max-w-5xl flex flex-col items-center gap-5 animate-in fade-in duration-300">
      <div className="text-center space-y-1.5">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-mono font-bold uppercase tracking-widest">
          <Trophy className="w-4 h-4" />
          <span>{programTitle || t("modeQuiz")}</span>
        </div>
        <h2 className="text-4xl md:text-5xl font-black tracking-tight text-foreground">
          {t("quizPodiumTitle")}
        </h2>
        <p className="text-sm text-muted-foreground font-sans">
          {t("quizPodiumSubtitle")}
        </p>
      </div>

      {entries.length === 0 ? (
        <p className="text-muted-foreground font-sans">{t("quizNoStandingsYet")}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full items-end">
            {topThree.map((entry, index) => {
              const isFirst = index === 0;
              const isSecond = index === 1;
              const desktopOrderClass =
                topThree.length >= 2
                  ? isFirst
                    ? "md:order-2"
                    : isSecond
                      ? "md:order-1"
                      : "md:order-3"
                  : undefined;
              const isLight = isLightHexColor(entry.color);
              return (
                <div
                  key={entry.id}
                  className={cn(
                    "rounded-3xl border p-5 flex flex-col items-center text-center gap-2.5 shadow-2xl backdrop-blur-md",
                    desktopOrderClass,
                    isFirst
                      ? cn(
                          "border-amber-400/70 bg-amber-500/15 ring-2 ring-amber-400/40",
                          hasRest ? "md:py-6" : "md:py-10"
                        )
                      : isSecond
                        ? cn(
                            "border-slate-400/60 bg-card/80",
                            hasRest ? "md:py-5" : "md:py-7"
                          )
                        : cn(
                            "border-orange-500/50 bg-card/70",
                            hasRest ? "md:py-4" : "md:py-5"
                          )
                  )}
                >
                  <div
                    className={cn(
                      "w-14 h-14 rounded-2xl flex items-center justify-center border border-black/15 dark:border-white/20 shadow-lg",
                      isLight ? "text-zinc-950" : "text-white"
                    )}
                    style={{ backgroundColor: entry.color }}
                  >
                    {isFirst ? (
                      <Trophy className="w-7 h-7" />
                    ) : isSecond ? (
                      <Medal className="w-7 h-7" />
                    ) : (
                      <Award className="w-7 h-7" />
                    )}
                  </div>

                  <Badge variant="secondary" className="font-mono text-sm">
                    #{entry.rank}
                  </Badge>

                  <h3 className="text-2xl font-black text-foreground truncate max-w-full">
                    {entry.name}
                  </h3>

                  <span className="text-3xl font-mono font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {entry.score} {t("quizPointValueBadge")}
                  </span>
                </div>
              );
            })}
          </div>

          {hasRest && (
            <div className="w-full max-w-2xl space-y-2 max-h-[28vh] overflow-y-auto pr-1 custom-scrollbar">
              {rest.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-border/80 bg-card/70 px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-bold text-muted-foreground">
                      #{entry.rank}
                    </span>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-bold text-foreground truncate">
                      {entry.name}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {entry.score} {t("quizPointValueBadge")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
