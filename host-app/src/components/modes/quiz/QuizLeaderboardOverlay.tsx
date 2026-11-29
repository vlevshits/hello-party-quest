import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { QuizLeaderboardEntry } from "@/modes/types";

export interface QuizLeaderboardOverlayProps {
  entries: QuizLeaderboardEntry[];
}

export function QuizLeaderboardOverlay({ entries }: QuizLeaderboardOverlayProps) {
  const t = useT();

  return (
    <div className="fixed inset-0 z-30 bg-background/90 backdrop-blur-xl flex flex-col items-center justify-start sm:justify-center p-6 sm:p-8 overflow-y-auto animate-in fade-in duration-300">
      <div className="w-full max-w-3xl my-auto rounded-3xl border border-indigo-500/40 bg-card/85 p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Trophy className="w-6 h-6" />
          </div>
          <h2 className="text-3xl font-black tracking-wide text-foreground uppercase font-sans">
            {t("leaderboard")}
          </h2>
        </div>

        {entries.length === 0 ? (
          <p className="text-center text-muted-foreground font-sans">
            {t("quizNoStandingsYet")}
          </p>
        ) : (
          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1 custom-scrollbar">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-border/80 bg-background/60 px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <Badge
                    variant={entry.rank === 1 ? "default" : "secondary"}
                    className="font-mono text-sm px-3 py-1"
                  >
                    #{entry.rank}
                  </Badge>
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/15 dark:border-white/30"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-xl font-bold text-foreground truncate">
                    {entry.name}
                  </span>
                </div>

                <span className="text-2xl font-mono font-black text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                  {entry.score} {t("quizPointValueBadge")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
