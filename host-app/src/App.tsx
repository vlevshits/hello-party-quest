import { useState, useCallback, useEffect, useMemo } from "react";
import { useSerialConnection } from "./hooks/useSerialConnection";
import { useButtonBox } from "./hooks/useButtonBox";
import { useProjectorSync } from "./hooks/useProjectorSync";
import { useAccessibilityPermission } from "./hooks/useAccessibilityPermission";
import { useI18n } from "./hooks/useI18n";
import { useTeamManager } from "./hooks/useTeamManager";
import { serialReceiver } from "./services/serialReceiver";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";
import { ProjectorView } from "./components/ProjectorView";
import { AccessibilityPermissionBanner } from "./components/AccessibilityPermissionBanner";
import { Console } from "./components/Console";
import { IpadToolbar } from "./components/IpadToolbar";
import { TeamManagerModal } from "./components/TeamManager/TeamManagerModal";
import { GameStateSync, OperatingMode, ButtonAssignmentMode, BoxEventStatus } from "./modes/types";
import { getAssignmentMode } from "./modes/config";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  const { language, setLanguage, t } = useI18n();
  const [isTestMode, setIsTestModeState] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_test_mode") === "true";
  });

  const setIsTestMode = useCallback((val: boolean) => {
    setIsTestModeState(val);
    localStorage.setItem("quest_hub_test_mode", val ? "true" : "false");
  }, []);

  const connection = useSerialConnection();
  const teamManager = useTeamManager();

  const handlePhysicalPress = useCallback(
    (boxId: number) => {
      return teamManager.handleBoxPressedForAssignment(boxId);
    },
    [teamManager]
  );

  const buttonBox = useButtonBox(language, handlePhysicalPress, isTestMode);

  // Sync connected button boxes with team assignment manager
  useEffect(() => {
    teamManager.setConnectedBoxes(buttonBox.boxes);
  }, [buttonBox.boxes, teamManager]);

  const accessibility = useAccessibilityPermission();
  const [gameState, setGameState] = useState<GameStateSync>({});
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isTeamManagerOpen, setIsTeamManagerOpen] = useState<boolean>(false);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  }, []);

  // Keyboard shortcut listener for iPad OS navigation (Cmd+B / Ctrl+B)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [projectorZoom, setProjectorZoomState] = useState<number>(() => {
    const saved = localStorage.getItem("quest_hub_projector_zoom");
    const parsed = saved ? parseFloat(saved) : 2;
    return isNaN(parsed) || parsed < 1 || parsed > 3 ? 2 : parsed;
  });

  const setProjectorZoom = useCallback((val: number) => {
    setProjectorZoomState(val);
    localStorage.setItem("quest_hub_projector_zoom", val.toString());
  }, []);

  const [projectorTitle, setProjectorTitleState] = useState<string>(() => {
    return localStorage.getItem("quest_hub_projector_title") || "QUEST SPECTATOR";
  });

  const setProjectorTitle = useCallback((val: string) => {
    setProjectorTitleState(val);
    localStorage.setItem("quest_hub_projector_title", val);
  }, []);

  const [projectorBgImage, setProjectorBgImageState] = useState<string | null>(() => {
    return localStorage.getItem("quest_hub_projector_bg") || null;
  });

  const setProjectorBgImage = useCallback((val: string | null) => {
    setProjectorBgImageState(val);
    if (val) {
      localStorage.setItem("quest_hub_projector_bg", val);
    } else {
      localStorage.removeItem("quest_hub_projector_bg");
    }
  }, []);

  // Apply zoom scaling on root documentElement when in projector mode
  useEffect(() => {
    if (isProjector) {
      document.documentElement.classList.add("projector-view");
      document.documentElement.setAttribute("data-view", "projector");
      document.documentElement.style.fontSize = `${(projectorZoom || 2) * 100}%`;
    } else {
      document.documentElement.classList.remove("projector-view");
      document.documentElement.removeAttribute("data-view");
      document.documentElement.style.fontSize = "";
    }
  }, [isProjector, projectorZoom]);

  const handleEmulateClick = useCallback(async (boxId: number) => {
    try {
      await serialReceiver.emulateButtonPress(boxId);
    } catch (_) {
      const handled = teamManager.handleBoxPressedForAssignment(boxId);
      if (!handled) {
        buttonBox.setBoxes((prev) =>
          prev.map((b) =>
            b.id === boxId
              ? { ...b, lastEvent: BoxEventStatus.Pressed, lastEventTime: new Date().toLocaleTimeString() }
              : b
          )
        );
        if (buttonBox.mode === OperatingMode.Simple) {
          setTimeout(() => {
            buttonBox.setBoxes((prev) =>
              prev.map((b) =>
                b.id === boxId && b.lastEvent === BoxEventStatus.Pressed
                  ? { ...b, lastEvent: BoxEventStatus.Idle }
                  : b
              )
            );
          }, 1000);
        }
      }
    }
  }, [teamManager, buttonBox]);

  const assignmentMode = useMemo(() => {
    return getAssignmentMode(buttonBox.mode, teamManager.gameFormat);
  }, [buttonBox.mode, teamManager.gameFormat]);

  // Combined game state payload synced to Projector
  const fullSyncedState = useMemo(() => {
    return {
      ...gameState,
      sessionTeams: teamManager.sessionTeams,
      boxAssignments: teamManager.boxAssignments,
      activeTeamTurnId: teamManager.activeTeamTurnId,
      gameFormat: teamManager.gameFormat,
      assignmentMode,
      stageLeaderboard: teamManager.stageLeaderboard,
    };
  }, [
    gameState,
    teamManager.sessionTeams,
    teamManager.boxAssignments,
    teamManager.activeTeamTurnId,
    teamManager.gameFormat,
    teamManager.stageLeaderboard,
    assignmentMode,
  ]);

  useProjectorSync(isProjector, {
    mode: buttonBox.mode,
    setMode: buttonBox.setMode,
    boxes: buttonBox.boxes,
    setBoxes: buttonBox.setBoxes,
    isConnected: connection.isConnected,
    setIsConnected: connection.setIsConnected,
    isConnecting: connection.isConnecting,
    setIsConnecting: connection.setIsConnecting,
    gameState: fullSyncedState,
    setGameState,
    language,
    setLanguage,
    projectorZoom,
    setProjectorZoom,
    projectorTitle,
    setProjectorTitle,
    projectorBgImage,
    setProjectorBgImage,
  });

  const handleGameStateChange = useCallback((newState: GameStateSync) => {
    setGameState((prev) => ({ ...prev, ...newState }));
  }, []);

  const handleModeChange = useCallback(
    async (newMode: OperatingMode) => {
      setGameState({});
      await buttonBox.handleModeChange(newMode);

      // If switching to a dedicated mode with existing assignments, restore LED colors
      const nextAssignmentMode = getAssignmentMode(newMode, teamManager.gameFormat);
      if (nextAssignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
        for (const box of buttonBox.boxes) {
          const teamId = teamManager.boxAssignments[box.id];
          if (teamId) {
            const team = teamManager.sessionTeams.find((t) => t.id === teamId);
            if (team?.color) {
              await serialReceiver.setHexColor(box.id, team.color).catch(console.error);
            }
          }
        }
      }
    },
    [buttonBox, teamManager.gameFormat, teamManager.boxAssignments, teamManager.sessionTeams]
  );

  if (isProjector) {
    return (
      <ProjectorView
        mode={buttonBox.mode}
        boxes={buttonBox.boxes}
        language={language}
        t={t}
        isConnected={connection.isConnected}
        projectorTitle={projectorTitle}
        projectorBgImage={projectorBgImage}
        {...fullSyncedState}
      />
    );
  }

  return (
    <div
      style={{
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
      className="flex flex-col h-screen min-h-[100dvh] w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden"
    >
      {/* Top iPadOS Navigation Toolbar */}
      <IpadToolbar
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={toggleSidebar}
        isConnected={connection.isConnected}
        isConnecting={connection.isConnecting}
        activeDevicesCount={buttonBox.boxes.length}
        activeTeamsCount={teamManager.sessionTeams.length}
        onOpenTeamManager={() => setIsTeamManagerOpen(true)}
        isTestMode={isTestMode}
        onToggleTestMode={setIsTestMode}
        language={language}
        onLanguageChange={setLanguage}
        t={t}
      />

      <div className="flex flex-1 min-h-0 w-full overflow-hidden relative">
        {/* Sidebar Container with smooth collapse transition */}
        <div
          className={`h-full transition-all duration-300 ease-in-out shrink-0 z-20 ${
            isSidebarOpen
              ? "w-80 opacity-100"
              : "w-0 opacity-0 overflow-hidden pointer-events-none"
          }`}
        >
          <Sidebar
            connectionMode={connection.connectionMode}
            setConnectionMode={connection.setConnectionMode}
            ports={connection.ports}
            bleDevices={connection.bleDevices}
            selectedPort={connection.selectedPort}
            setSelectedPort={connection.setSelectedPort}
            isConnected={connection.isConnected}
            isConnecting={connection.isConnecting}
            isScanning={connection.isScanning}
            toggleConnection={connection.toggleConnection}
            scanPorts={connection.scanPorts}
            lastPingTime={connection.lastPingTime}
            language={language}
            t={t}
            boxes={buttonBox.boxes}
            onTurnOffAll={buttonBox.turnOffAllStandbyColors}
            selectedPaletteId={buttonBox.selectedPaletteId}
            onSelectPalette={buttonBox.selectPalette}
            onApplyPalette={buttonBox.selectPalette}
            projectorZoom={projectorZoom}
            onProjectorZoomChange={setProjectorZoom}
            projectorTitle={projectorTitle}
            onProjectorTitleChange={setProjectorTitle}
            projectorBgImage={projectorBgImage}
            onProjectorBgImageChange={setProjectorBgImage}
            teamManager={teamManager}
            onOpenTeamManager={() => setIsTeamManagerOpen(true)}
          />
        </div>

        {/* Main Content Viewport */}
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
            onResetPressed={buttonBox.clearAllPressedStates}
            teamManager={teamManager}
          />
        </div>
      </div>

      {/* Team Manager Modal */}
      <TeamManagerModal
        isOpen={isTeamManagerOpen}
        onClose={() => setIsTeamManagerOpen(false)}
        teamManager={teamManager}
        language={language}
        t={t}
      />

      {/* Bottom Live Serial Console */}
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
