import { Radio, Pause } from "lucide-react";
import { ButtonBox, OperatingMode, RoundStatus, ButtonAssignmentMode, GameFormat, Team, StageLeaderboardEntry, ScoringMode } from "../modes/types";
import { ProjectorHeader } from "./ProjectorView/projector-header";
import { PresenterView as ProjectorSimpleView } from "./modes/simple/presenter-view";
import { PresenterView as ProjectorFirstWinView } from "./modes/firstWin/presenter-view";
import { PresenterView as ProjectorPressAllView } from "./modes/pressAll/presenter-view";
import { PresenterView as ProjectorColorMatchView } from "./modes/colorMatch/presenter-view";
import { PresenterView as ProjectorSimonView } from "./modes/simon/presenter-view";
import { PresenterView as ProjectorHotPotatoView } from "./modes/hotPotato/presenter-view";
import { PresenterView as ProjectorFastestFingerView } from "./modes/fastestFinger/presenter-view";
import { PresenterView as ProjectorWhackMoleView } from "./modes/whackMole/presenter-view";
import { PresenterView as ProjectorEliminationView } from "./modes/elimination/presenter-view";
import { PresenterView as ProjectorGuessMovieView } from "./modes/guessMovie/presenter-view";
import { PresenterView as ProjectorGuessPictureView } from "./modes/guessPicture/presenter-view";
import { GameStateSync } from "../modes/types";

interface ProjectorViewProps {
  mode: OperatingMode;
  boxes: ButtonBox[];
  language: "en" | "ru";
  t: (key: any) => string;
  isConnected: boolean;
  projectorZoom?: number;
  projectorTitle?: string;
  projectorBgImage?: string | null;
  projectorShowHeader?: boolean;
  projectorShowFooter?: boolean;
  isMasterPaused?: boolean;
  scoringMode?: ScoringMode;
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
  targetBoxId?: number | null;
  boxColors?: Record<number, string>;
  roundResult?: "SUCCESS" | "FAILED" | null;
  simonSequence?: number[];
  simonCurrentStep?: number;
  simonPhase?: "idle" | "playback" | "player";
  simonRound?: number;
  hotBoxId?: number | null;
  ffPhase?: "idle" | "waiting" | "active" | "finished";
  ffDisqualified?: number[];
  ffReactionMs?: number | null;
  moleBoxId?: number | null;
  moleScore?: number;
  moleMisses?: number;
  moleScoreLimit?: number;
  moleTimeLimit?: number;
  moleTimeRemaining?: number;
  elimPressTimestamps?: Record<number, number>;
  elimEliminatedIds?: number[];
  elimRound?: number;
  elimWinnerId?: number | null;
  colorMatchCurrentRound?: number;
  colorMatchRoundsLimit?: number;
  colorMatchScore?: number;
  colorMatchMisses?: number;
  ffCurrentRound?: number;
  ffRoundsLimit?: number;
  ffScores?: Record<number, number>;
  ffBestReactions?: Record<number, number>;
  guessMovieState?: GameStateSync["guessMovieState"];
  guessPictureState?: GameStateSync["guessPictureState"];
  sessionTeams?: Team[];
  boxAssignments?: Record<number, string>;
  activeTeamTurnId?: string | null;
  gameFormat?: GameFormat;
  assignmentMode?: ButtonAssignmentMode;
  stageLeaderboard?: StageLeaderboardEntry[];
}


export function ProjectorView(props: ProjectorViewProps) {
  const {
    mode,
    boxes,
    language,
    t,
    isConnected,
    projectorZoom = 1,
    projectorTitle = "QUEST SPECTATOR",
    projectorBgImage = null,
    projectorShowHeader = true,
    projectorShowFooter = true,
    roundStatus = RoundStatus.Idle,
    winnerId = null,
    timers = {},
    targetBoxId = null,
    boxColors = {},
    roundResult = null,
    simonSequence = [],
    simonCurrentStep = 0,
    simonPhase = "idle",
    simonRound = 0,
    hotBoxId = null,
    ffPhase = "idle",
    ffDisqualified = [],
    ffReactionMs = null,
    ffCurrentRound = 0,
    ffRoundsLimit = 5,
    ffScores = {},
    ffBestReactions = {},
    moleBoxId = null,
    moleScore = 0,
    moleMisses = 0,
    moleScoreLimit = 10,
    moleTimeLimit = 60,
    moleTimeRemaining = 60,
    elimPressTimestamps = {},
    elimEliminatedIds = [],
    elimRound = 0,
    elimWinnerId = null,
    colorMatchCurrentRound = 0,
    colorMatchRoundsLimit = 5,
    colorMatchScore = 0,
    colorMatchMisses = 0,
    guessMovieState,
    guessPictureState,
    sessionTeams = [],
    boxAssignments = {},
    activeTeamTurnId = null,
    gameFormat = GameFormat.Team,
    assignmentMode = ButtonAssignmentMode.DirectEmulation,
    isMasterPaused = false,
  } = props;


  const activeTeam = sessionTeams.find((t) => t.id === activeTeamTurnId) || null;

  return (
    <div
      style={{
        paddingTop: "max(2rem, env(safe-area-inset-top, 0px))",
        paddingBottom: "max(2rem, env(safe-area-inset-bottom, 0px))",
        paddingLeft: "max(2rem, env(safe-area-inset-left, 0px))",
        paddingRight: "max(2rem, env(safe-area-inset-right, 0px))",
        backgroundImage: projectorBgImage ? `url(${projectorBgImage})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      className="min-h-screen w-screen bg-zinc-950 text-zinc-100 font-sans flex flex-col justify-between relative overflow-hidden select-none"
    >
      {/* MASTER PAUSE OVERLAY */}
      {isMasterPaused && (
        <div className="absolute inset-0 z-50 bg-zinc-950/85 backdrop-blur-2xl flex flex-col items-center justify-center animate-in fade-in duration-300">
          <div className="bg-zinc-900/90 border border-amber-500/40 rounded-3xl p-12 flex flex-col items-center gap-5 max-w-xl text-center shadow-2xl shadow-amber-500/10">
            <div className="w-24 h-24 rounded-3xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-[0_0_35px_rgba(245,158,11,0.35)] animate-pulse">
              <Pause className="w-12 h-12 fill-amber-400" />
            </div>
            <div>
              <h2 className="text-4xl font-black tracking-wider text-zinc-100 uppercase font-sans">
                {t("gamePausedTitle")}
              </h2>
              <p className="text-base font-sans text-zinc-400 mt-2 max-w-md">
                {t("gamePausedDesc")}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Background overlay if custom background image is set, or ambient glows if default */}
      {projectorBgImage ? (
        <div className="absolute inset-0 bg-zinc-950/80 backdrop-blur-sm pointer-events-none" />
      ) : (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-indigo-500/5 blur-[120px]" />
          <div className="absolute -bottom-[30%] -right-[10%] w-[60%] h-[70%] rounded-full bg-sky-500/5 blur-[120px]" />
        </div>
      )}


      {projectorShowHeader && (
        <ProjectorHeader
          mode={mode}
          t={t}
          projectorTitle={projectorTitle}
          activeTeam={activeTeam}
          assignmentMode={assignmentMode}
        />
      )}

      {/* Main Content Area */}
      <main
        className="projector-canvas flex-1 flex flex-col justify-center items-center relative z-10 py-6 w-full"
        style={{ ["--projector-scale" as any]: projectorZoom || 1 }}
      >
        {mode === OperatingMode.GuessMovie ? (
          <ProjectorGuessMovieView guessMovieState={guessMovieState} boxes={boxes} language={language} t={t} />
        ) : mode === OperatingMode.GuessPicture ? (
          <ProjectorGuessPictureView guessPictureState={guessPictureState} boxes={boxes} language={language} t={t} />
        ) : boxes.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 border border-dashed border-zinc-800/80 rounded-3xl bg-zinc-900/10 max-w-xl text-center animate-in zoom-in duration-300">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-6 text-zinc-500 shadow-inner">
              <Radio className="w-8 h-8 animate-pulse text-zinc-400" />
            </div>
            <h3 className="text-zinc-300 font-semibold text-lg">{t("awaitingConnections")}</h3>
            <p className="text-zinc-500 text-sm mt-3 leading-relaxed">
              {t("noBoxesRegistered")}
            </p>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col justify-center items-center">
            {mode === OperatingMode.Simple && <ProjectorSimpleView boxes={boxes} t={t} />}
            {mode === OperatingMode.FirstWin && (
              <ProjectorFirstWinView
                roundStatus={roundStatus}
                winnerId={winnerId}
                boxes={boxes}
                timers={timers}
                t={t}
                assignmentMode={assignmentMode}
                boxAssignments={boxAssignments}
                sessionTeams={sessionTeams}
                gameFormat={gameFormat}
              />
            )}
            {mode === OperatingMode.PressAll && (
              <ProjectorPressAllView
                roundStatus={roundStatus}
                boxes={boxes}
                timers={timers}
                t={t}
              />
            )}
            {mode === OperatingMode.ColorMatch && (
              <ProjectorColorMatchView
                roundStatus={roundStatus}
                targetBoxId={targetBoxId}
                boxColors={boxColors}
                roundResult={roundResult}
                boxes={boxes}
                language={language}
                t={t}
                currentRound={colorMatchCurrentRound}
                roundsLimit={colorMatchRoundsLimit}
                score={colorMatchScore}
                misses={colorMatchMisses}
              />
            )}
            {mode === OperatingMode.Simon && (
              <ProjectorSimonView
                roundStatus={roundStatus}
                roundResult={roundResult}
                simonSequence={simonSequence}
                simonCurrentStep={simonCurrentStep}
                simonPhase={simonPhase}
                simonRound={simonRound}
                boxes={boxes}
                boxColors={boxColors}
                t={t}
              />
            )}
            {mode === OperatingMode.HotPotato && (
              <ProjectorHotPotatoView
                roundStatus={roundStatus}
                winnerId={winnerId}
                hotBoxId={hotBoxId}
                roundResult={roundResult}
                boxes={boxes}
                t={t}
              />
            )}
            {mode === OperatingMode.FastestFinger && (
              <ProjectorFastestFingerView
                ffPhase={ffPhase}
                ffDisqualified={ffDisqualified}
                ffReactionMs={ffReactionMs}
                winnerId={winnerId}
                boxes={boxes}
                timers={timers}
                t={t}
                currentRound={ffCurrentRound}
                roundsLimit={ffRoundsLimit}
                scores={ffScores}
                bestReactions={ffBestReactions}
              />
            )}
            {mode === OperatingMode.WhackMole && (
              <ProjectorWhackMoleView
                roundStatus={roundStatus}
                moleBoxId={moleBoxId}
                moleScore={moleScore}
                moleMisses={moleMisses}
                moleScoreLimit={moleScoreLimit}
                moleTimeLimit={moleTimeLimit}
                moleTimeRemaining={moleTimeRemaining}
                boxes={boxes}
                t={t}
              />
            )}
            {mode === OperatingMode.Elimination && (
              <ProjectorEliminationView
                roundStatus={roundStatus}
                elimPressTimestamps={elimPressTimestamps}
                elimEliminatedIds={elimEliminatedIds}
                elimRound={elimRound}
                elimWinnerId={elimWinnerId}
                boxes={boxes}
                t={t}
              />
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      {projectorShowFooter && (
        <footer className="relative z-10 border-t border-zinc-900 pt-5 flex justify-between items-center text-xs text-zinc-500 font-mono">
          <span>© HELLO PARTY QUEST - {t("projectorCompanionScreen").toUpperCase()}</span>
          <div className="flex items-center gap-3">
            <span>{t("projectorStatus")}</span>
            {!isConnected ? (
              <span className="text-red-500 uppercase tracking-wider font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                {t("projectorDisconnect")}
              </span>
            ) : (
              <span className="text-emerald-400 uppercase tracking-wider font-bold flex items-center gap-1">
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
