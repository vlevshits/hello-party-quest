import { memo, useEffect, useState } from "react";
import { CheckCircle2, Clock, HelpCircle, Lock, Sparkles, Trophy, XCircle } from "lucide-react";
import { Badge, Progress } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { FormattedText } from "@/lib/richText";
import { cn } from "@/lib/utils";
import { QUIZ_SHARED_SCORE_ID, computeRemainingTimerMs, getQuizFontFamilyCss } from "@/modes/quiz";
import type { ButtonBox, QuizSyncState, Team } from "@/modes/types";
import {
  GameFormat,
  QuizFontFamily,
  QuizInputMode,
  QuizMediaTrack,
  QuizScoringMode,
  QuizSlideLayout,
  QuizSlideType,
  QuizStatus,
} from "@/types/enums";
import { QuizLeaderboardOverlay } from "./QuizLeaderboardOverlay";
import { QuizMediaStage } from "./QuizMediaStage";
import { QuizOptionGrid } from "./QuizOptionGrid";
import { QuizPodiumView } from "./QuizPodiumView";

export interface QuizPresenterViewProps {
  quizState?: QuizSyncState;
  boxes?: ButtonBox[];
  sessionTeams?: Team[];
  gameFormat?: GameFormat;
}

function formatSecReadout(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export const PresenterView = memo(function PresenterView({
  quizState,
  boxes = [],
  sessionTeams = [],
}: QuizPresenterViewProps) {
  const t = useT();
  const timerDurationMs = quizState?.timerDurationMs ?? 0;
  const timerRemainingMs = quizState?.timerRemainingMs ?? 0;
  const timerAnchorAt = quizState?.timerAnchorAt ?? null;

  const [liveRemainingMs, setLiveRemainingMs] = useState(() =>
    computeRemainingTimerMs(timerRemainingMs, timerAnchorAt, Date.now())
  );

  useEffect(() => {
    setLiveRemainingMs(
      computeRemainingTimerMs(timerRemainingMs, timerAnchorAt, Date.now())
    );
    if (timerAnchorAt === null) return;
    const interval = setInterval(() => {
      setLiveRemainingMs(
        computeRemainingTimerMs(timerRemainingMs, timerAnchorAt, Date.now())
      );
    }, 100);
    return () => clearInterval(interval);
  }, [timerRemainingMs, timerAnchorAt]);

  if (!quizState) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center gap-3 text-muted-foreground">
        <HelpCircle className="w-12 h-12 text-indigo-500 dark:text-indigo-400 animate-pulse" />
        <h2 className="text-2xl font-bold text-foreground">{t("modeQuiz")}</h2>
        <p className="text-sm">{t("quizAwaitingStartHint")}</p>
      </div>
    );
  }

  const {
    programTitle,
    inputMode,
    scoringMode,
    pointsEnabled,
    timerEnabled,
    sharedScore,
    status,
    slideIndex,
    currentSlide,
    optionsVisible,
    mappedOptionBoxes,
    optionColors,
    selectedOptionIds,
    buzzedTeamId,
    playback,
    showLeaderboard,
    isLastSlideCorrect,
    podiumEntries,
  } = quizState;

  const isSharedScore =
    pointsEnabled && scoringMode === QuizScoringMode.SharedScore;

  const buzzedBoxId =
    buzzedTeamId && buzzedTeamId.startsWith("box-")
      ? Number(buzzedTeamId.slice(4))
      : null;
  const buzzedBox =
    buzzedBoxId !== null && Number.isInteger(buzzedBoxId)
      ? boxes.find((box) => box.id === buzzedBoxId) ?? null
      : null;

  const buzzedResponder =
    sessionTeams.find((team) => team.id === buzzedTeamId) ??
    podiumEntries.find((entry) => entry.id === buzzedTeamId) ??
    (buzzedBoxId !== null && Number.isInteger(buzzedBoxId)
      ? {
          id: buzzedTeamId ?? `box-${buzzedBoxId}`,
          name: `${t("quizBoxBadgePrefix")}${buzzedBoxId}`,
          color: buzzedBox?.color || "#6366f1",
        }
      : buzzedTeamId === QUIZ_SHARED_SCORE_ID
        ? {
            id: QUIZ_SHARED_SCORE_ID,
            name: t("quizSharedTeamLabel"),
            color: "#6366f1",
          }
        : null);

  const isRevealTrackActive =
    status === QuizStatus.RevealAnswer &&
    currentSlide?.type === QuizSlideType.Question &&
    Boolean(currentSlide.revealMedia);

  const stageAsset =
    currentSlide?.type === QuizSlideType.Question &&
    (isRevealTrackActive || playback?.track === QuizMediaTrack.Reveal) &&
    currentSlide.revealMedia
      ? currentSlide.revealMedia
      : currentSlide?.media;

  const timerPct =
    timerDurationMs > 0
      ? Math.max(0, Math.min(100, (liveRemainingMs / timerDurationMs) * 100))
      : 0;

  const hasCompactMediaStage =
    (inputMode === QuizInputMode.Choice && optionsVisible) ||
    status === QuizStatus.RevealAnswer;

  const activeLayout =
    quizState.slideLayout ?? currentSlide?.layout ?? QuizSlideLayout.ClassicTop;
  const activeFont =
    quizState.slideFont ?? currentSlide?.font ?? QuizFontFamily.System;
  const activeFontCss = getQuizFontFamilyCss(activeFont);
  const hasStageAsset = Boolean(stageAsset);

  const statusCallouts = (
    <>
      {status === QuizStatus.Buzzed && buzzedResponder && (
        <div
          className="px-8 py-4 rounded-3xl border flex items-center gap-4 shadow-2xl animate-in zoom-in duration-200"
          style={{
            backgroundColor: `${buzzedResponder.color}20`,
            borderColor: `${buzzedResponder.color}80`,
          }}
        >
          <Sparkles className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground">
            {t("quizBuzzerSpotlight")}
          </span>
          <span className="text-3xl font-black text-foreground">
            {buzzedResponder.name}
          </span>
        </div>
      )}

      {status === QuizStatus.TimeUp && (
        <Badge variant="destructive" className="text-base px-5 py-1.5 font-mono uppercase tracking-wider">
          {t("quizStatusTimeUp")}
        </Badge>
      )}

      {status === QuizStatus.LockedIn && (
        <Badge
          variant="outline"
          className="text-base px-5 py-1.5 font-mono uppercase tracking-wider border-indigo-500/60 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 gap-2 animate-in fade-in duration-200"
        >
          <Lock className="w-4 h-4" />
          <span>{t("quizLockedInBadge")}</span>
        </Badge>
      )}
    </>
  );

  const revealCallout =
    status === QuizStatus.RevealAnswer &&
    currentSlide?.type === QuizSlideType.Question ? (
      <div
        className={cn(
          "w-full rounded-2xl border border-indigo-500/40 bg-card/85 p-5 space-y-2 shadow-xl",
          activeLayout === QuizSlideLayout.SplitLeft ||
            (activeLayout === QuizSlideLayout.SplitMediaLeft && hasStageAsset)
            ? "text-left"
            : "max-w-3xl text-center"
        )}
      >
        <div
          className={cn(
            "flex items-center gap-2 flex-wrap",
            activeLayout === QuizSlideLayout.SplitLeft ||
              (activeLayout === QuizSlideLayout.SplitMediaLeft && hasStageAsset)
              ? "justify-start"
              : "justify-center"
          )}
        >
          {isLastSlideCorrect === true && (
            <Badge variant="success" className="gap-1.5 text-sm px-3 py-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t("quizCorrectBadge")}</span>
            </Badge>
          )}
          {isLastSlideCorrect === false && (
            <Badge variant="destructive" className="gap-1.5 text-sm px-3 py-1">
              <XCircle className="w-4 h-4" />
              <span>{t("quizIncorrectBadge")}</span>
            </Badge>
          )}
          {currentSlide.acceptedAnswer && (
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
              {currentSlide.acceptedAnswer}
            </span>
          )}
        </div>
        <FormattedText
          text={currentSlide.explanation}
          className="text-base text-muted-foreground"
        />
      </div>
    ) : null;

  return (
    <div
      data-slide-font={activeFont}
      style={{ fontFamily: activeFontCss }}
      className="relative w-full my-auto flex flex-col items-center justify-center gap-5 px-4 py-2"
    >
      {status === QuizStatus.Idle && (
        <div className="rounded-3xl border border-indigo-500/40 bg-card/80 dark:bg-zinc-900/60 p-10 max-w-2xl w-full text-center space-y-4 shadow-2xl">
          <h2 className="text-3xl md:text-4xl font-black text-foreground tracking-tight">
            {programTitle || t("modeQuiz")}
          </h2>
          <p className="text-base text-muted-foreground">
            {t("quizAwaitingStartHint")}
          </p>
        </div>
      )}

      {status === QuizStatus.Finished &&
        (!pointsEnabled ? (
          <div className="rounded-3xl border border-indigo-500/40 bg-card/85 dark:bg-zinc-900/60 p-10 max-w-xl w-full text-center space-y-4 shadow-2xl animate-in fade-in duration-300">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-mono font-bold uppercase tracking-widest">
              <Sparkles className="w-4 h-4" />
              <span>{programTitle || t("modeQuiz")}</span>
            </div>
            <h2 className="text-4xl font-black tracking-tight text-foreground">
              {t("quizCompleteTitle")}
            </h2>
            <p className="text-base text-muted-foreground">
              {t("quizCompleteSubtitle")}
            </p>
          </div>
        ) : isSharedScore ? (
          <div className="rounded-3xl border border-indigo-500/40 bg-card/85 dark:bg-zinc-900/60 p-10 max-w-xl w-full text-center space-y-4 shadow-2xl animate-in fade-in duration-300">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-mono font-bold uppercase tracking-widest">
              <Trophy className="w-4 h-4" />
              <span>{programTitle || t("modeQuiz")}</span>
            </div>
            <h2 className="text-4xl font-black tracking-tight text-foreground">
              {t("quizFinalScoreTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("quizFinalScoreSubtitle")}
            </p>
            <div className="pt-2">
              <span className="text-5xl md:text-6xl font-mono font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                {sharedScore} {t("quizPointValueBadge")}
              </span>
            </div>
          </div>
        ) : (
          <QuizPodiumView programTitle={programTitle} entries={podiumEntries} />
        ))}

      {status !== QuizStatus.Idle &&
        status !== QuizStatus.Finished &&
        currentSlide?.type === QuizSlideType.Info && (
          <div
            data-slide-layout={activeLayout}
            className={cn(
              "w-full animate-in fade-in duration-300",
              (activeLayout === QuizSlideLayout.SplitLeft ||
                activeLayout === QuizSlideLayout.SplitMediaLeft) &&
                hasStageAsset
                ? "max-w-6xl"
                : "max-w-5xl flex flex-col items-center text-center gap-6"
            )}
          >
            {activeLayout === QuizSlideLayout.SplitLeft && hasStageAsset ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center w-full max-w-6xl">
                <div className="md:col-span-6 flex flex-col items-start text-left gap-4">
                  <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
                    {t("quizSlideLabel")} {slideIndex + 1} · {t("quizInfoSlideBadge")}
                  </Badge>
                  <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight">
                    {currentSlide.title}
                  </h2>
                  <FormattedText
                    text={currentSlide.body}
                    className="text-xl md:text-2xl text-muted-foreground leading-relaxed"
                  />
                </div>
                <div className="md:col-span-6">
                  <QuizMediaStage asset={stageAsset} playback={playback} size="split" />
                </div>
              </div>
            ) : activeLayout === QuizSlideLayout.SplitMediaLeft && hasStageAsset ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center w-full max-w-6xl">
                <div className="md:col-span-6">
                  <QuizMediaStage asset={stageAsset} playback={playback} size="split" />
                </div>
                <div className="md:col-span-6 flex flex-col items-start text-left gap-4">
                  <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
                    {t("quizSlideLabel")} {slideIndex + 1} · {t("quizInfoSlideBadge")}
                  </Badge>
                  <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight">
                    {currentSlide.title}
                  </h2>
                  <FormattedText
                    text={currentSlide.body}
                    className="text-xl md:text-2xl text-muted-foreground leading-relaxed"
                  />
                </div>
              </div>
            ) : activeLayout === QuizSlideLayout.StackedList ? (
              <div className="rounded-3xl border border-indigo-500/40 bg-card/80 dark:bg-zinc-900/65 p-10 max-w-4xl w-full text-center space-y-5 shadow-2xl flex flex-col items-center">
                <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
                  {t("quizSlideLabel")} {slideIndex + 1} · {t("quizInfoSlideBadge")}
                </Badge>
                <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight max-w-4xl">
                  {currentSlide.title}
                </h2>
                <FormattedText
                  text={currentSlide.body}
                  className="text-xl md:text-2xl text-muted-foreground max-w-3xl leading-relaxed"
                />
                <QuizMediaStage asset={stageAsset} playback={playback} />
              </div>
            ) : (
              <>
                <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
                  {t("quizSlideLabel")} {slideIndex + 1} · {t("quizInfoSlideBadge")}
                </Badge>
                <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight max-w-4xl">
                  {currentSlide.title}
                </h2>
                <FormattedText
                  text={currentSlide.body}
                  className="text-xl md:text-2xl text-muted-foreground max-w-3xl leading-relaxed"
                />
                <QuizMediaStage
                  asset={stageAsset}
                  playback={playback}
                  size={
                    activeLayout === QuizSlideLayout.MediaHero ||
                    activeLayout === QuizSlideLayout.TopSingleRow
                      ? "hero"
                      : "default"
                  }
                />
              </>
            )}
          </div>
        )}

      {status !== QuizStatus.Idle &&
        status !== QuizStatus.Finished &&
        currentSlide?.type === QuizSlideType.Question && (
          <div
            data-slide-layout={activeLayout}
            className={cn(
              "w-full flex flex-col items-center gap-5 animate-in fade-in duration-300",
              activeLayout === QuizSlideLayout.SplitLeft ||
                (activeLayout === QuizSlideLayout.SplitMediaLeft && hasStageAsset)
                ? "max-w-6xl"
                : "max-w-5xl"
            )}
          >
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-mono">
                  {t("quizSlideLabel")} {slideIndex + 1}
                </Badge>
                {pointsEnabled && currentSlide.points !== undefined && (
                  <Badge variant="secondary" className="font-mono">
                    {currentSlide.points} {t("quizPointValueBadge")}
                  </Badge>
                )}
                {pointsEnabled && isSharedScore && (
                  <Badge variant="secondary" className="font-mono gap-1">
                    <Trophy className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      {sharedScore} {t("quizPointValueBadge")}
                    </span>
                  </Badge>
                )}
              </div>

              {timerEnabled && timerDurationMs > 0 && (
                <div className="flex items-center gap-3 min-w-[200px]">
                  <Clock
                    className={cn(
                      "w-5 h-5",
                      status === QuizStatus.TimeUp
                        ? "text-red-600 dark:text-red-400"
                        : "text-indigo-600 dark:text-indigo-400"
                    )}
                  />
                  <Progress value={timerPct} className="w-32 h-2.5" />
                  <span className="font-mono text-lg font-black tabular-nums text-foreground">
                    {formatSecReadout(liveRemainingMs)}
                  </span>
                </div>
              )}
            </div>

            {activeLayout === QuizSlideLayout.SplitLeft &&
            (inputMode === QuizInputMode.Choice || hasStageAsset) ? (
              inputMode === QuizInputMode.Choice ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center w-full max-w-6xl">
                  <div className="md:col-span-5 flex flex-col items-start text-left gap-4">
                    <h2 className="text-3xl md:text-4xl font-black text-foreground leading-tight">
                      {currentSlide.prompt}
                    </h2>
                    <QuizMediaStage
                      asset={stageAsset}
                      playback={playback}
                      size="compact"
                    />
                    {statusCallouts}
                    {revealCallout}
                  </div>
                  <div className="md:col-span-7 w-full">
                    <QuizOptionGrid
                      options={currentSlide.options ?? []}
                      optionsVisible={optionsVisible}
                      status={status}
                      optionColors={optionColors}
                      mappedOptionBoxes={mappedOptionBoxes}
                      selectedOptionIds={selectedOptionIds}
                      layout={QuizSlideLayout.SplitLeft}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center w-full max-w-6xl">
                  <div className="md:col-span-6 flex flex-col items-start text-left gap-4">
                    <h2 className="text-3xl md:text-4xl font-black text-foreground leading-tight">
                      {currentSlide.prompt}
                    </h2>
                    {statusCallouts}
                    {revealCallout}
                  </div>
                  <div className="md:col-span-6 w-full">
                    <QuizMediaStage
                      asset={stageAsset}
                      playback={playback}
                      size="split"
                    />
                  </div>
                </div>
              )
            ) : activeLayout === QuizSlideLayout.SplitMediaLeft && hasStageAsset ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center w-full max-w-6xl">
                <div
                  className={cn(
                    "w-full",
                    inputMode === QuizInputMode.Choice ? "md:col-span-5" : "md:col-span-6"
                  )}
                >
                  <QuizMediaStage
                    asset={stageAsset}
                    playback={playback}
                    size="split"
                  />
                </div>
                <div
                  className={cn(
                    "flex flex-col items-start text-left gap-4",
                    inputMode === QuizInputMode.Choice ? "md:col-span-7" : "md:col-span-6"
                  )}
                >
                  <h2 className="text-3xl md:text-4xl font-black text-foreground leading-tight">
                    {currentSlide.prompt}
                  </h2>
                  {statusCallouts}
                  {inputMode === QuizInputMode.Choice && (
                    <QuizOptionGrid
                      options={currentSlide.options ?? []}
                      optionsVisible={optionsVisible}
                      status={status}
                      optionColors={optionColors}
                      mappedOptionBoxes={mappedOptionBoxes}
                      selectedOptionIds={selectedOptionIds}
                      layout={QuizSlideLayout.SplitMediaLeft}
                    />
                  )}
                  {revealCallout}
                </div>
              </div>
            ) : activeLayout === QuizSlideLayout.MediaHero ? (
              <>
                <h2 className="text-2xl md:text-3xl font-black text-foreground text-center leading-tight max-w-4xl">
                  {currentSlide.prompt}
                </h2>

                <QuizMediaStage
                  asset={stageAsset}
                  playback={playback}
                  size="hero"
                />

                {statusCallouts}

                {inputMode === QuizInputMode.Choice && (
                  <QuizOptionGrid
                    options={currentSlide.options ?? []}
                    optionsVisible={optionsVisible}
                    status={status}
                    optionColors={optionColors}
                    mappedOptionBoxes={mappedOptionBoxes}
                    selectedOptionIds={selectedOptionIds}
                    layout={QuizSlideLayout.MediaHero}
                  />
                )}

                {revealCallout}
              </>
            ) : (
              <>
                <h2 className="text-3xl md:text-4xl font-black text-foreground text-center leading-tight max-w-4xl">
                  {currentSlide.prompt}
                </h2>

                <QuizMediaStage
                  asset={stageAsset}
                  playback={playback}
                  compact={hasCompactMediaStage}
                />

                {statusCallouts}

                {inputMode === QuizInputMode.Choice && (
                  <QuizOptionGrid
                    options={currentSlide.options ?? []}
                    optionsVisible={optionsVisible}
                    status={status}
                    optionColors={optionColors}
                    mappedOptionBoxes={mappedOptionBoxes}
                    selectedOptionIds={selectedOptionIds}
                    layout={activeLayout}
                  />
                )}

                {revealCallout}
              </>
            )}
          </div>
        )}

      {showLeaderboard && pointsEnabled && !isSharedScore && (
        <QuizLeaderboardOverlay entries={podiumEntries} />
      )}
    </div>
  );
});
