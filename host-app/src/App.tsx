import { useState, useCallback } from "react";
import { useSerialConnection } from "./hooks/useSerialConnection";
import { useButtonBox } from "./hooks/useButtonBox";
import { useProjectorSync } from "./hooks/useProjectorSync";
import { useAccessibilityPermission } from "./hooks/useAccessibilityPermission";
import { useI18n } from "./hooks/useI18n";
import { serialReceiver } from "./services/serialReceiver";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";
import { ProjectorView } from "./components/ProjectorView";
import { AccessibilityPermissionBanner } from "./components/AccessibilityPermissionBanner";
import { Console } from "./components/Console";
import { GameStateSync, OperatingMode } from "./modes/types";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  const { language, setLanguage, t } = useI18n();
  const connection = useSerialConnection();
  const buttonBox = useButtonBox(language);
  const accessibility = useAccessibilityPermission();
  const [gameState, setGameState] = useState<GameStateSync>({});
  const [isTestMode, setIsTestModeState] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_test_mode") === "true";
  });

  const setIsTestMode = useCallback((val: boolean) => {
    setIsTestModeState(val);
    localStorage.setItem("quest_hub_test_mode", val ? "true" : "false");
  }, []);

  const handleEmulateClick = useCallback(async (boxId: number) => {
    await serialReceiver.emulateButtonPress(boxId);
  }, []);

  useProjectorSync(isProjector, {
    mode: buttonBox.mode,
    setMode: buttonBox.setMode,
    boxes: buttonBox.boxes,
    setBoxes: buttonBox.setBoxes,
    isConnected: connection.isConnected,
    setIsConnected: connection.setIsConnected,
    isConnecting: connection.isConnecting,
    setIsConnecting: connection.setIsConnecting,
    gameState,
    setGameState
  });

  const handleGameStateChange = useCallback((newState: GameStateSync) => {
    setGameState((prev) => ({ ...prev, ...newState }));
  }, []);

  const handleModeChange = useCallback(async (newMode: OperatingMode) => {
    setGameState({});
    await buttonBox.handleModeChange(newMode);
  }, [buttonBox]);

  if (isProjector) {
    return (
      <ProjectorView
        mode={buttonBox.mode}
        boxes={buttonBox.boxes}
        language={language}
        t={t}
        isConnected={connection.isConnected}
        {...gameState}
      />
    );
  }

  return (
    <div className="flex flex-col h-screen h-[100dvh] w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        <Sidebar
          connectionMode={connection.connectionMode}
          setConnectionMode={connection.setConnectionMode}
          ports={connection.ports}
          bleDevices={connection.bleDevices}
          selectedPort={connection.selectedPort}
          setSelectedPort={connection.setSelectedPort}
          isConnected={connection.isConnected}
          isConnecting={connection.isConnecting}
          toggleConnection={connection.toggleConnection}
          scanPorts={connection.scanPorts}
          lastPingTime={connection.lastPingTime}
          language={language}
          setLanguage={setLanguage}
          t={t}
          isTestMode={isTestMode}
          setIsTestMode={setIsTestMode}
          boxes={buttonBox.boxes}
          onTurnOffAll={buttonBox.turnOffAllStandbyColors}
          onApplyPalette={buttonBox.applyPaletteToAllBoxes}
          namingMode={buttonBox.namingMode}
          onNamingModeChange={buttonBox.setNamingMode}
          onRegenerateNames={() => buttonBox.regenerateButtonNames()}
        />

        <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
          {accessibility.hasAccessibilityPermission === false && (
            <AccessibilityPermissionBanner
              onGrantPermission={accessibility.openAccessibilitySettings}
              t={t}
            />
          )}

          <DeviceGrid
            boxes={buttonBox.boxes}
            hotkeys={buttonBox.hotkeys}
            onColorChange={buttonBox.handleColorChange}
            onToggleLock={buttonBox.toggleLock}
            onSaveHotkey={buttonBox.saveHotkey}
            onRenameBox={buttonBox.renameBox}
            unregisterDevice={buttonBox.unregisterDevice}
            onResetAllDevices={buttonBox.resetAllDevices}
            t={t}
            language={language}
            mode={buttonBox.mode}
            handleModeChange={handleModeChange}
            onGameStateChange={handleGameStateChange}
            roundStatus={gameState.roundStatus}
            winnerId={gameState.winnerId}
            timers={gameState.timers}
            boxColors={gameState.boxColors}
            moleBoxId={gameState.moleBoxId}
            targetBoxId={gameState.targetBoxId}
            hotBoxId={gameState.hotBoxId}
            isTestMode={isTestMode}
            onEmulateClick={handleEmulateClick}
          />
        </div>
      </div>

      <Console
        logs={connection.logs}
        showRawLogs={connection.showRawLogs}
        setShowRawLogs={connection.setShowRawLogs}
        t={t}
      />
    </div>
  );
}

export default App;
