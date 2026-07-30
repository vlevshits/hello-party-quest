import { useSerialHub } from "./hooks/useSerialHub";
import { useI18n } from "./hooks/useI18n";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";
import { ProjectorView } from "./components/ProjectorView";
import { AccessibilityPermissionBanner } from "./components/AccessibilityPermissionBanner";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  const hub = useSerialHub(isProjector);
  const { language, setLanguage, t } = useI18n();

  if (isProjector) {
    return (
      <ProjectorView
        mode={hub.mode}
        roundStatus={hub.roundStatus}
        winnerId={hub.winnerId}
        timers={hub.timers}
        targetBoxId={hub.targetBoxId}
        roundResult={hub.roundResult}
        boxes={hub.boxes}
        language={language}
        t={t}
        simonSequence={hub.simonSequence || []}
        simonCurrentStep={hub.simonCurrentStep || 0}
        simonPhase={hub.simonPhase || "idle"}
        simonRound={hub.simonRound || 0}
        hotBoxId={hub.hotBoxId}
        ffPhase={hub.ffPhase || "idle"}
        ffDisqualified={hub.ffDisqualified || []}
        ffReactionMs={hub.ffReactionMs}
        moleBoxId={hub.moleBoxId}
        moleScore={hub.moleScore || 0}
        moleMisses={hub.moleMisses || 0}
        moleScoreLimit={hub.moleScoreLimit || 10}
        moleTimeLimit={hub.moleTimeLimit || 60}
        moleTimeRemaining={hub.moleTimeRemaining || 60}
        elimPressTimestamps={hub.elimPressTimestamps || {}}
        elimEliminatedIds={hub.elimEliminatedIds || []}
        elimRound={hub.elimRound || 0}
        elimWinnerId={hub.elimWinnerId}
        isConnected={hub.isConnected}
      />
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      <Sidebar
        ports={hub.ports}
        selectedPort={hub.selectedPort}
        setSelectedPort={hub.setSelectedPort}
        isConnected={hub.isConnected}
        isConnecting={hub.isConnecting}
        toggleConnection={hub.toggleConnection}
        scanPorts={hub.scanPorts}
        logs={hub.logs}
        lastPingTime={hub.lastPingTime}
        showRawLogs={hub.showRawLogs}
        setShowRawLogs={hub.setShowRawLogs}
        language={language}
        setLanguage={setLanguage}
        t={t}
      />

      <div className="flex flex-col flex-1 overflow-hidden">
        {hub.hasAccessibilityPermission === false && (
          <AccessibilityPermissionBanner
            onGrantPermission={hub.openAccessibilitySettings}
            t={t}
          />
        )}

        <DeviceGrid
          boxes={hub.boxes}
          hotkeys={hub.hotkeys}
          onColorChange={hub.handleColorChange}
          onToggleLock={hub.toggleLock}
          onSaveHotkey={hub.saveHotkey}
          t={t}
          language={language}
          mode={hub.mode}
          roundStatus={hub.roundStatus}
          winnerId={hub.winnerId}
          timers={hub.timers}
          targetBoxId={hub.targetBoxId}
          roundResult={hub.roundResult}
          handleModeChange={hub.handleModeChange}
          startRound={hub.startRound}
          successRound={hub.successRound}
          skipRound={hub.skipRound}
          resetRound={hub.resetRound}
          resetGame={hub.resetGame}
          resetSimonRound={hub.resetSimonRound}
          unregisterDevice={hub.unregisterDevice}
          // Simon Says
          simonSequence={hub.simonSequence}
          simonCurrentStep={hub.simonCurrentStep}
          simonPhase={hub.simonPhase}
          simonStartSteps={hub.simonStartSteps}
          setSimonStartSteps={hub.setSimonStartSteps}
          simonGrowSteps={hub.simonGrowSteps}
          setSimonGrowSteps={hub.setSimonGrowSteps}
          simonRound={hub.simonRound}
          startSimonRound={hub.startSimonRound}
          simonAdvance={hub.simonAdvance}
          // Hot Potato
          hotBoxId={hub.hotBoxId}
          // Fastest Finger
          ffPhase={hub.ffPhase}
          ffDisqualified={hub.ffDisqualified}
          ffReactionMs={hub.ffReactionMs}
          startFastestFinger={hub.startFastestFinger}
          // Whack-a-Mole
          moleBoxId={hub.moleBoxId}
          moleScore={hub.moleScore}
          moleMisses={hub.moleMisses}
          moleScoreLimit={hub.moleScoreLimit}
          setMoleScoreLimit={hub.setMoleScoreLimit}
          moleTimeLimit={hub.moleTimeLimit}
          setMoleTimeLimit={hub.setMoleTimeLimit}
          moleInterval={hub.moleInterval}
          setMoleInterval={hub.setMoleInterval}
          moleTimeRemaining={hub.moleTimeRemaining}
          startWhackMole={hub.startWhackMole}
          // Elimination
          elimPressTimestamps={hub.elimPressTimestamps}
          elimEliminatedIds={hub.elimEliminatedIds}
          elimRound={hub.elimRound}
          elimWinnerId={hub.elimWinnerId}
          elimEvaluate={hub.elimEvaluate}
          elimStartNextRound={hub.elimStartNextRound}
        />
      </div>
    </div>
  );
}

export default App;
