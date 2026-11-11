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
import { GeneralSettingsModal } from "./components/Settings/GeneralSettingsModal";
import { GameStateSync, OperatingMode, ButtonAssignmentMode, BoxEventStatus } from "./modes/types";
import { SoundEffectType } from "./types/enums";
import { soundEngine } from "./services/soundEngine";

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

  // Sync connected button boxes & color updater with team assignment manager
  useEffect(() => {
    teamManager.setConnectedBoxes(buttonBox.boxes);
    teamManager.setOnBoxColorChange?.(buttonBox.handleColorChange);
  }, [buttonBox.boxes, buttonBox.handleColorChange, teamManager]);

  const accessibility = useAccessibilityPermission();
  const [gameState, setGameState] = useState<GameStateSync>({});
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isTeamManagerOpen, setIsTeamManagerOpen] = useState<boolean>(false);
  const [isGeneralSettingsOpen, setIsGeneralSettingsOpen] = useState<boolean>(false);
  const [isMasterPaused, setIsMasterPaused] = useState<boolean>(false);


  const toggleMasterPause = useCallback(async () => {
    setIsMasterPaused((prev) => {
      const next = !prev;
      if (next) {
        serialReceiver.pauseAll().catch(console.error);
      } else {
        serialReceiver.resumeAll().catch(console.error);
      }
      return next;
    });
  }, []);

  // Keyboard shortcut listener for Master Pause (Space / Esc) and iPad OS navigation (Cmd+B / Ctrl+B)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
        return;
      }

      if (!isInput && (e.code === "Space" || e.key === " ")) {
        e.preventDefault();
        toggleMasterPause();
        return;
      }

      if (!isInput && e.key === "Escape" && isMasterPaused) {
        e.preventDefault();
        toggleMasterPause();
        return;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleMasterPause, isMasterPaused]);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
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

  const [projectorShowHeader, setProjectorShowHeaderState] = useState<boolean>(() => {
    const saved = localStorage.getItem("quest_hub_projector_show_header");
    return saved !== "false";
  });

  const setProjectorShowHeader = useCallback((val: boolean) => {
    setProjectorShowHeaderState(val);
    localStorage.setItem("quest_hub_projector_show_header", val ? "true" : "false");
  }, []);

  const [projectorShowFooter, setProjectorShowFooterState] = useState<boolean>(() => {
    const saved = localStorage.getItem("quest_hub_projector_show_footer");
    return saved !== "false";
  });

  const setProjectorShowFooter = useCallback((val: boolean) => {
    setProjectorShowFooterState(val);
    localStorage.setItem("quest_hub_projector_show_footer", val ? "true" : "false");
  }, []);

  // Apply zoom scaling on root documentElement when in projector mode
  useEffect(() => {
    if (isProjector) {
      document.documentElement.classList.add("projector-view");
      document.documentElement.setAttribute("data-view", "projector");
      document.documentElement.style.fontSize = `${(projectorZoom || 2) * 100}%`;
      document.documentElement.style.setProperty("--projector-scale", `${projectorZoom || 1}`);
    } else {
      document.documentElement.classList.remove("projector-view");
      document.documentElement.removeAttribute("data-view");
      document.documentElement.style.fontSize = "";
      document.documentElement.style.removeProperty("--projector-scale");
    }
  }, [isProjector, projectorZoom]);

  const handleEmulateClick = useCallback(async (boxId: number) => {
    try {
      await serialReceiver.emulateButtonPress(boxId);
    } catch (_) {
      const handled = teamManager.handleBoxPressedForAssignment(boxId);
      if (!handled) {
        soundEngine.playSfx(SoundEffectType.Buzzer);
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
      scoringMode: teamManager.scoringMode,
      isMasterPaused,
      assignmentMode,
      stageLeaderboard: teamManager.stageLeaderboard,
    };
  }, [
    gameState,
    teamManager.sessionTeams,
    teamManager.boxAssignments,
    teamManager.activeTeamTurnId,
    teamManager.gameFormat,
    teamManager.scoringMode,
    teamManager.stageLeaderboard,
    isMasterPaused,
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
    projectorShowHeader,
    setProjectorShowHeader,
    projectorShowFooter,
    setProjectorShowFooter,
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
        projectorZoom={projectorZoom}
        projectorTitle={projectorTitle}
        projectorBgImage={projectorBgImage}
        projectorShowHeader={projectorShowHeader}
        projectorShowFooter={projectorShowFooter}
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
        isTestMode={isTestMode}
        onToggleTestMode={setIsTestMode}
        isMasterPaused={isMasterPaused}
        onToggleMasterPause={toggleMasterPause}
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
            teamManager={teamManager}
            onOpenTeamManager={() => setIsTeamManagerOpen(true)}
            onOpenGeneralSettings={() => setIsGeneralSettingsOpen(true)}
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
            onProbe={buttonBox.probeBox}
            probingBoxId={buttonBox.probingBoxId}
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

      {/* General & Appearance Settings Modal */}
      <GeneralSettingsModal
        isOpen={isGeneralSettingsOpen}
        onClose={() => setIsGeneralSettingsOpen(false)}
        projectorZoom={projectorZoom}
        onProjectorZoomChange={setProjectorZoom}
        projectorTitle={projectorTitle}
        onProjectorTitleChange={setProjectorTitle}
        projectorBgImage={projectorBgImage}
        onProjectorBgImageChange={setProjectorBgImage}
        projectorShowHeader={projectorShowHeader}
        onProjectorShowHeaderChange={setProjectorShowHeader}
        projectorShowFooter={projectorShowFooter}
        onProjectorShowFooterChange={setProjectorShowFooter}
        selectedPaletteId={buttonBox.selectedPaletteId}
        onSelectPalette={buttonBox.selectPalette}
        onTurnOffAll={buttonBox.turnOffAllStandbyColors}
        selectedAnimationMode={buttonBox.selectedAnimationMode}
        onSelectAnimationMode={buttonBox.selectAnimationMode}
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

