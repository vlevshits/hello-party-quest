import { useState, useCallback, useEffect, useMemo, lazy, Suspense } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useSerialConnection } from "../../hooks/useSerialConnection";
import { useButtonBox } from "../../hooks/useButtonBox";
import { useProjectorSync } from "../../hooks/useProjectorSync";
import { useAccessibilityPermission } from "../../hooks/useAccessibilityPermission";
import { useI18n } from "../../hooks/useI18n";
import { useTeamManager } from "../../hooks/useTeamManager";
import { serialReceiver, isTauriRuntime } from "../../services/serialReceiver";
import { Sidebar } from "../Sidebar";
import { DeviceGrid } from "../DeviceGrid";
import { AccessibilityPermissionBanner } from "../AccessibilityPermissionBanner";
import { Console } from "../Console";
import { IpadToolbar } from "../IpadToolbar";
import { GameStateSync, OperatingMode, ButtonAssignmentMode } from "../../modes/types";
import { SoundEffectType } from "../../types/enums";
import { soundEngine } from "../../services/soundEngine";
import { getAssignmentMode } from "../../modes/config";

const TeamManagerModal = lazy(() =>
  import("../TeamManager/TeamManagerModal").then((m) => ({ default: m.TeamManagerModal }))
);
const GeneralSettingsModal = lazy(() =>
  import("../Settings/GeneralSettingsModal").then((m) => ({ default: m.GeneralSettingsModal }))
);

export default function OperatorApp() {
  const { language, setLanguage, t } = useI18n();
  const [isTestMode, setIsTestModeState] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_test_mode") === "true";
  });

  const setIsTestMode = useCallback((val: boolean) => {
    setIsTestModeState(val);
    localStorage.setItem("quest_hub_test_mode", val ? "true" : "false");
  }, []);

  const connection = useSerialConnection(t);
  const teamManager = useTeamManager();

  const handlePhysicalPress = useCallback(
    (boxId: number) => {
      return teamManager.handleBoxPressedForAssignment(boxId);
    },
    [teamManager.handleBoxPressedForAssignment]
  );

  const buttonBox = useButtonBox(language, handlePhysicalPress, isTestMode);

  useEffect(() => {
    teamManager.setConnectedBoxes(buttonBox.boxes);
    teamManager.setOnBoxColorChange?.(buttonBox.handleColorChange);
  }, [
    buttonBox.boxes,
    buttonBox.handleColorChange,
    teamManager.setConnectedBoxes,
    teamManager.setOnBoxColorChange,
  ]);

  const accessibility = useAccessibilityPermission();
  const [gameState, setGameState] = useState<GameStateSync>({});
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isTeamManagerOpen, setIsTeamManagerOpen] = useState<boolean>(false);
  const [isGeneralSettingsOpen, setIsGeneralSettingsOpen] = useState<boolean>(false);
  const [isMasterPaused, setIsMasterPaused] = useState<boolean>(false);

  // Reset master pause state if hardware receiver disconnects
  useEffect(() => {
    if (!connection.isConnected && !isTestMode) {
      setIsMasterPaused(false);
    }
  }, [connection.isConnected, isTestMode]);

  // Gate OS-level keyboard macros strictly to Simple mode when unpaused & not buzz-assigning
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const enabled =
      buttonBox.mode === OperatingMode.Simple &&
      !isMasterPaused &&
      !teamManager.buzzToAssignTeamId;
    invoke<void>("set_macros_enabled", { enabled }).catch(() => {});
  }, [buttonBox.mode, isMasterPaused, teamManager.buzzToAssignTeamId]);

  useEffect(() => {
    return () => {
      if (isTauriRuntime()) {
        invoke<void>("set_macros_enabled", { enabled: false }).catch(() => {});
      }
    };
  }, []);

  const toggleMasterPause = useCallback(async () => {
    const next = !isMasterPaused;
    setIsMasterPaused(next);
    if (next) {
      serialReceiver.pauseAll().catch(console.error);
    } else {
      serialReceiver.resumeAll().catch(console.error);
    }
  }, [isMasterPaused]);

  // Keyboard shortcut listener for Master Pause (Space / Esc) and iPadOS navigation (Cmd+B / Ctrl+B)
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
    return Number.isNaN(parsed) || parsed < 1 || parsed > 3 ? 2 : parsed;
  });

  const setProjectorZoom = useCallback((val: number) => {
    setProjectorZoomState(val);
    localStorage.setItem("quest_hub_projector_zoom", val.toString());
  }, []);

  const [projectorTitle, setProjectorTitleState] = useState<string>(() => {
    return localStorage.getItem("quest_hub_projector_title") || "";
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
    return localStorage.getItem("quest_hub_projector_show_header") !== "false";
  });

  const setProjectorShowHeader = useCallback((val: boolean) => {
    setProjectorShowHeaderState(val);
    localStorage.setItem("quest_hub_projector_show_header", val ? "true" : "false");
  }, []);

  const [projectorShowFooter, setProjectorShowFooterState] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_projector_show_footer") !== "false";
  });

  const setProjectorShowFooter = useCallback((val: boolean) => {
    setProjectorShowFooterState(val);
    localStorage.setItem("quest_hub_projector_show_footer", val ? "true" : "false");
  }, []);

  const handleEmulateClick = useCallback(
    async (boxId: number) => {
      const wasBuzzAssigning = Boolean(teamManager.buzzToAssignTeamId);
      await serialReceiver.emulateButtonPress(boxId);
      if (!isTauriRuntime() && buttonBox.mode === OperatingMode.Simple && !wasBuzzAssigning) {
        soundEngine.playSfx(SoundEffectType.Buzzer);
      }
    },
    [teamManager.buzzToAssignTeamId, buttonBox.mode]
  );

  const assignmentMode = useMemo(() => {
    return getAssignmentMode(buttonBox.mode, teamManager.gameFormat);
  }, [buttonBox.mode, teamManager.gameFormat]);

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

  useProjectorSync(false, {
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

  const handleGameStateChange = useCallback((newState: Partial<GameStateSync>) => {
    setGameState((prev) => {
      const keys = Object.keys(newState) as (keyof GameStateSync)[];
      if (keys.length === 0) return prev;
      const hasChange = keys.some((k) => !Object.is(prev[k], newState[k]));
      return hasChange ? { ...prev, ...newState } : prev;
    });
  }, []);

  const handleModeChange = useCallback(
    async (newMode: OperatingMode) => {
      setGameState({});
      teamManager.clearStageResults();
      buttonBox.setMode(newMode);

      // Restore standby colors & unlock buttons so switching away from WhackMole/ColorMatch/Simon never leaves LEDs black
      await serialReceiver.restoreStandby().catch(console.error);
      await buttonBox.reapplyStandbyColors();
      await buttonBox.clearAllPressedStates();

      const nextAssignmentMode = getAssignmentMode(newMode, teamManager.gameFormat);
      if (nextAssignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
        for (const box of buttonBox.boxes) {
          const teamId = teamManager.boxAssignments[box.id];
          if (teamId) {
            const team = teamManager.sessionTeams.find((item) => item.id === teamId);
            if (team?.color) {
              await serialReceiver.setHexColor(box.id, team.color).catch(console.error);
            }
          }
        }
      }
    },
    [buttonBox, teamManager]
  );

  return (
    <div
      style={{
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
      className="flex flex-col h-screen min-h-[100dvh] w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden"
    >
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
            isConnected={connection.isConnected}
            isMasterPaused={isMasterPaused}
            onEmulateClick={handleEmulateClick}
            onResetPressed={buttonBox.clearAllPressedStates}
            teamManager={teamManager}
            onProbe={buttonBox.probeBox}
            probingBoxId={buttonBox.probingBoxId}
          />
        </div>
      </div>

      {isTeamManagerOpen && (
        <Suspense fallback={null}>
          <TeamManagerModal
            isOpen={isTeamManagerOpen}
            onClose={() => setIsTeamManagerOpen(false)}
            teamManager={teamManager}
            language={language}
            t={t}
          />
        </Suspense>
      )}

      {isGeneralSettingsOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      <Console
        logs={connection.logs}
        showRawLogs={connection.showRawLogs}
        setShowRawLogs={connection.setShowRawLogs}
        t={t}
      />
    </div>
  );
}

