import { useSerialHub } from "./hooks/useSerialHub";
import { useI18n } from "./hooks/useI18n";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";
import { ProjectorView } from "./components/ProjectorView";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  const {
    ports,
    selectedPort,
    setSelectedPort,
    isConnected,
    isConnecting,
    logs,
    boxes,
    hotkeys,
    scanPorts,
    toggleConnection,
    handleColorChange,
    toggleLock,
    saveHotkey,
    lastPingTime,
    showRawLogs,
    setShowRawLogs,
    hasAccessibilityPermission,
    openAccessibilitySettings,
    
    // Operating modes states & functions
    mode,
    roundStatus,
    winnerId,
    timers,
    targetBoxId,
    roundResult,
    handleModeChange,
    startRound,
    successRound,
    skipRound,
    resetRound,
    resetGame,
    resetSimonRound,
    unregisterDevice,

    // Simon Says
    simonSequence,
    simonCurrentStep,
    simonPhase,
    simonStartSteps,
    setSimonStartSteps,
    simonGrowSteps,
    setSimonGrowSteps,
    simonRound,
    startSimonRound,
    simonAdvance,

    // Hot Potato
    hotBoxId,

    // Fastest Finger
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    startFastestFinger,

    // Whack-a-Mole
    moleBoxId,
    moleScore,
    moleMisses,
    moleScoreLimit,
    setMoleScoreLimit,
    moleTimeLimit,
    setMoleTimeLimit,
    moleInterval,
    setMoleInterval,
    moleTimeRemaining,
    startWhackMole,

    // Elimination
    elimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    elimEvaluate,
    elimStartNextRound,
  } = useSerialHub(isProjector);

  const { language, setLanguage, t } = useI18n();

  if (isProjector) {
    return (
      <ProjectorView
        mode={mode}
        roundStatus={roundStatus}
        winnerId={winnerId}
        timers={timers}
        targetBoxId={targetBoxId}
        roundResult={roundResult}
        boxes={boxes}
        language={language}
        t={t}
        simonSequence={simonSequence || []}
        simonCurrentStep={simonCurrentStep || 0}
        simonPhase={simonPhase || "idle"}
        simonRound={simonRound || 0}
        hotBoxId={hotBoxId}
        ffPhase={ffPhase || "idle"}
        ffDisqualified={ffDisqualified || []}
        ffReactionMs={ffReactionMs}
        moleBoxId={moleBoxId}
        moleScore={moleScore || 0}
        moleMisses={moleMisses || 0}
        moleScoreLimit={moleScoreLimit || 10}
        moleTimeLimit={moleTimeLimit || 60}
        moleTimeRemaining={moleTimeRemaining || 60}
        elimPressTimestamps={elimPressTimestamps || {}}
        elimEliminatedIds={elimEliminatedIds || []}
        elimRound={elimRound || 0}
        elimWinnerId={elimWinnerId}
        isConnected={isConnected}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      <Sidebar
        ports={ports}
        selectedPort={selectedPort}
        setSelectedPort={setSelectedPort}
        isConnected={isConnected}
        isConnecting={isConnecting}
        toggleConnection={toggleConnection}
        scanPorts={scanPorts}
        logs={logs}
        lastPingTime={lastPingTime}
        showRawLogs={showRawLogs}
        setShowRawLogs={setShowRawLogs}
        language={language}
        setLanguage={setLanguage}
        t={t}
      />

      <div className="flex flex-col flex-1 overflow-hidden">
        {hasAccessibilityPermission === false && (
          <div className="bg-amber-950/40 border-b border-amber-900/60 px-6 py-4 flex items-center justify-between gap-4 animate-in slide-in-from-top duration-300">
            <div className="flex items-center gap-3">
              <div className="bg-amber-500/10 text-amber-500 p-2 rounded-lg border border-amber-500/20">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h4 className="font-semibold text-amber-200 text-sm">Accessibility Permissions Required</h4>
                <p className="text-xs text-amber-400/80 mt-0.5">Quest Hub needs Accessibility permissions to trigger keyboard macros. Emulation is currently paused.</p>
              </div>
            </div>
            <button
              onClick={openAccessibilitySettings}
              className="bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-zinc-950 text-xs font-semibold px-4 py-2 rounded-lg transition shadow-lg shadow-amber-500/10"
            >
              Grant Permission
            </button>
          </div>
        )}

        <DeviceGrid
          boxes={boxes}
          hotkeys={hotkeys}
          onColorChange={handleColorChange}
          onToggleLock={toggleLock}
          onSaveHotkey={saveHotkey}
          t={t}
          language={language}
          mode={mode}
          roundStatus={roundStatus}
          winnerId={winnerId}
          timers={timers}
          targetBoxId={targetBoxId}
          roundResult={roundResult}
          handleModeChange={handleModeChange}
          startRound={startRound}
          successRound={successRound}
          skipRound={skipRound}
          resetRound={resetRound}
          resetGame={resetGame}
          resetSimonRound={resetSimonRound}
          unregisterDevice={unregisterDevice}
          // Simon Says
          simonSequence={simonSequence}
          simonCurrentStep={simonCurrentStep}
          simonPhase={simonPhase}
          simonStartSteps={simonStartSteps}
          setSimonStartSteps={setSimonStartSteps}
          simonGrowSteps={simonGrowSteps}
          setSimonGrowSteps={setSimonGrowSteps}
          simonRound={simonRound}
          startSimonRound={startSimonRound}
          simonAdvance={simonAdvance}
          // Hot Potato
          hotBoxId={hotBoxId}
          // Fastest Finger
          ffPhase={ffPhase}
          ffDisqualified={ffDisqualified}
          ffReactionMs={ffReactionMs}
          startFastestFinger={startFastestFinger}
          // Whack-a-Mole
          moleBoxId={moleBoxId}
          moleScore={moleScore}
          moleMisses={moleMisses}
          moleScoreLimit={moleScoreLimit}
          setMoleScoreLimit={setMoleScoreLimit}
          moleTimeLimit={moleTimeLimit}
          setMoleTimeLimit={setMoleTimeLimit}
          moleInterval={moleInterval}
          setMoleInterval={setMoleInterval}
          moleTimeRemaining={moleTimeRemaining}
          startWhackMole={startWhackMole}
          // Elimination
          elimPressTimestamps={elimPressTimestamps}
          elimEliminatedIds={elimEliminatedIds}
          elimRound={elimRound}
          elimWinnerId={elimWinnerId}
          elimEvaluate={elimEvaluate}
          elimStartNextRound={elimStartNextRound}
        />
      </div>
    </div>
  );
}

export default App;
