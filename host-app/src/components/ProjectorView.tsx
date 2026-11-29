import { Suspense } from "react";
import { Radio, Pause, AlertTriangle, RotateCcw } from "lucide-react";
import { Button, EmptyState, ErrorBoundary } from "@/components/ui";
import { ButtonAssignmentMode, OperatingMode, ProjectorSnapshot } from "../modes/types";
import { ProjectorColumns } from "../types/enums";
import { MODE_REGISTRY } from "../modes/registry";
import { useResolvedQuizMedia } from "../modes/quiz";
import { useT } from "../contexts/I18nContext";
import { ProjectorHeader } from "./ProjectorView/projector-header";
import { ProjectorLayoutProvider } from "./ProjectorView/projector-card-grid";

export interface ProjectorDisplaySettings {
  title?: string;
  bgImage?: string | null;
  showHeader?: boolean;
  showFooter?: boolean;
  columns?: ProjectorColumns;
}

export interface ProjectorViewProps {
  snapshot: ProjectorSnapshot;
  display?: ProjectorDisplaySettings;
}

export function ProjectorView({ snapshot, display }: ProjectorViewProps) {
  const t = useT();
  const { mode, boxes, isConnected, gameState } = snapshot;
  const projectorTitle = display?.title;
  const projectorBgImage = display?.bgImage ?? null;
  const projectorShowHeader = display?.showHeader ?? true;
  const projectorShowFooter = display?.showFooter ?? true;

  const isMasterPaused = gameState.isMasterPaused ?? false;
  const sessionTeams = gameState.sessionTeams ?? [];
  const activeTeamTurnId = gameState.activeTeamTurnId ?? null;
  const assignmentMode = gameState.assignmentMode ?? ButtonAssignmentMode.DirectEmulation;
  const activeTeam = sessionTeams.find((team) => team.id === activeTeamTurnId) || null;
  const quizBgSrc = useResolvedQuizMedia(
    mode === OperatingMode.Quiz ? gameState.quiz?.backgroundAsset : null
  );
  const hasQuizBg = mode === OperatingMode.Quiz && Boolean(quizBgSrc);
  const activeBgImage = hasQuizBg ? quizBgSrc : projectorBgImage;

  const { Presenter, selectProjectorSlice } = MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple];
  const showEmptyState =
    boxes.length === 0 &&
    mode !== OperatingMode.GuessMovie &&
    mode !== OperatingMode.GuessPicture &&
    mode !== OperatingMode.Quiz;

  return (
    <div
      style={{
        paddingTop: "max(1.25rem, env(safe-area-inset-top, 0px))",
        paddingBottom: "max(1.25rem, env(safe-area-inset-bottom, 0px))",
        paddingLeft: "max(1.25rem, env(safe-area-inset-left, 0px))",
        paddingRight: "max(1.25rem, env(safe-area-inset-right, 0px))",
        backgroundImage: activeBgImage ? `url("${activeBgImage}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      className="min-h-[100dvh] h-[100dvh] w-full bg-background text-foreground font-sans flex flex-col justify-between relative overflow-hidden select-none"
    >
      {isMasterPaused && (
        <div className="absolute inset-0 z-50 bg-background/85 backdrop-blur-2xl flex flex-col items-center justify-center animate-in fade-in duration-300">
          <div className="bg-card/90 border border-amber-500/40 rounded-3xl p-12 flex flex-col items-center gap-5 max-w-xl text-center shadow-2xl shadow-amber-500/10">
            <div className="w-24 h-24 rounded-3xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-[0_0_35px_rgba(245,158,11,0.35)] animate-pulse">
              <Pause className="w-12 h-12 fill-amber-600 dark:fill-amber-400" />
            </div>
            <div>
              <h2 className="text-4xl font-black tracking-wider text-foreground uppercase font-sans">{t("gamePaused")}</h2>
              <p className="text-base font-sans text-muted-foreground mt-2 max-w-md">{t("gamePausedDesc")}</p>
            </div>
          </div>
        </div>
      )}

      {hasQuizBg ? (
        <div className="absolute inset-0 bg-background/70 dark:bg-black/60 backdrop-blur-[2px] pointer-events-none" />
      ) : projectorBgImage ? (
        <div className="absolute inset-0 bg-background/80 backdrop-blur-sm pointer-events-none" />
      ) : (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-indigo-500/10 dark:bg-indigo-500/5 blur-[120px]" />
          <div className="absolute -bottom-[30%] -right-[10%] w-[60%] h-[70%] rounded-full bg-sky-500/10 dark:bg-sky-500/5 blur-[120px]" />
        </div>
      )}

      {projectorShowHeader && (
        <ProjectorHeader mode={mode} projectorTitle={projectorTitle} activeTeam={activeTeam} assignmentMode={assignmentMode} />
      )}

      <main className="projector-canvas flex-1 min-h-0 flex flex-col items-center relative z-10 py-4 w-full overflow-y-auto">
        <ErrorBoundary
          resetKeys={[mode]}
          onError={(error, info) => console.error("[ProjectorPresenterError]", error, info)}
          fallback={(_error, reset) => (
            <div className="flex flex-col items-center justify-center p-10 border border-red-500/30 rounded-3xl bg-card/80 dark:bg-zinc-900/60 max-w-lg text-center backdrop-blur-md">
              <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <h3 className="text-foreground font-semibold text-lg">{t("errorProjectorTitle")}</h3>
              <p className="text-muted-foreground text-sm mt-2">{t("errorGeneric")}</p>
              <Button onClick={reset} variant="outline" className="mt-5 min-h-11 gap-2">
                <RotateCcw className="w-4 h-4" />
                {t("errorRetry")}
              </Button>
            </div>
          )}
        >
          {showEmptyState ? (
            <EmptyState
              icon={<Radio className="w-8 h-8 animate-pulse text-muted-foreground" />}
              title={t("awaitingConnections")}
              description={t("noBoxesRegistered")}
              className="flex-none p-12 bg-card/50 dark:bg-zinc-900/10 max-w-xl animate-in zoom-in duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col justify-center items-center">
              <ProjectorLayoutProvider columns={display?.columns ?? ProjectorColumns.Auto}>
                <Suspense fallback={null}>
                  <Presenter {...selectProjectorSlice(snapshot)} />
                </Suspense>
              </ProjectorLayoutProvider>
            </div>
          )}
        </ErrorBoundary>
      </main>

      {projectorShowFooter && (
        <footer className="relative z-10 border-t border-border/80 pt-5 flex justify-between items-center text-xs text-muted-foreground font-mono">
          <span>© HELLO PARTY QUEST - {t("projectorCompanionScreen").toUpperCase()}</span>
          <div className="flex items-center gap-3">
            <span>{t("projectorStatus")}</span>
            {!isConnected ? (
              <span className="text-red-600 dark:text-red-500 uppercase tracking-wider font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-red-600 dark:bg-red-500 rounded-full" />
                {t("projectorDisconnect")}
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-400 uppercase tracking-wider font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                {t("receiverConnected")}
              </span>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
