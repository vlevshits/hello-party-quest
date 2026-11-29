import { useMemo, lazy, Suspense, ReactNode } from "react";
import { useProjectorBroadcaster } from "../../hooks/projector/useProjectorBroadcaster";
import { useI18n } from "../../hooks/useI18n";
import { useGlobalHotkeys } from "../../hooks/infra/useGlobalHotkeys";
import { ConnectionProvider, useConnectionState } from "../../contexts/ConnectionContext";
import { DevicesProvider, useDevicesState } from "../../contexts/DevicesContext";
import { GameSessionProvider, useGameSessionActions, useGameSessionState, useGameState } from "../../contexts/GameSessionContext";
import { SettingsProvider, useSettingsState } from "../../contexts/SettingsContext";
import { ShellUiProvider, useShellUiActions, useShellUiState } from "../../contexts/ShellUiContext";
import { TeamsProvider, useTeamsState } from "../../contexts/TeamsContext";
import { useTheme } from "../../contexts/ThemeContext";
import { Sidebar } from "../Sidebar";
import { DeviceGrid } from "../DeviceGrid";
import { AccessibilityPermissionBanner } from "../AccessibilityPermissionBanner";
import { Console } from "../Console";
import { IpadToolbar } from "../IpadToolbar";
import { getAssignmentMode } from "../../modes/config";
import { ModalId } from "../../types/enums";

const TeamManagerModal = lazy(() =>
  import("../TeamManager/TeamManagerModal").then((m) => ({ default: m.TeamManagerModal }))
);
const GeneralSettingsModal = lazy(() =>
  import("../Settings/GeneralSettingsModal").then((m) => ({ default: m.GeneralSettingsModal }))
);
const StageLeaderboardModal = lazy(() =>
  import("../RoundControlCenter/StageLeaderboardModal").then((m) => ({ default: m.StageLeaderboardModal }))
);

function ProjectorSyncBridge() {
  const { language } = useI18n();
  const { theme } = useTheme();
  const { projector } = useSettingsState();
  const { isConnected, isConnecting } = useConnectionState();
  const { boxes } = useDevicesState();
  const { mode, quizInputMode, isMasterPaused } = useGameSessionState();
  const { sessionTeams, boxAssignments, activeTeamTurnId, gameFormat, scoringMode, stageLeaderboard } = useTeamsState();
  const gameState = useGameState((s) => s);

  const assignmentMode = useMemo(
    () => getAssignmentMode(mode, gameFormat, quizInputMode),
    [mode, gameFormat, quizInputMode]
  );
  const fullSyncedState = useMemo(
    () => ({ ...gameState, v: 2 as const, sessionTeams, boxAssignments, activeTeamTurnId, gameFormat, scoringMode, isMasterPaused, assignmentMode, stageLeaderboard }),
    [gameState, sessionTeams, boxAssignments, activeTeamTurnId, gameFormat, scoringMode, stageLeaderboard, isMasterPaused, assignmentMode]
  );
  const syncPayload = useMemo(
    () => ({
      mode, boxes, isConnected, isConnecting, gameState: fullSyncedState, language, theme,
      projectorZoom: projector.zoom, projectorTitle: projector.title, projectorBgImage: projector.bgImage,
      projectorShowHeader: projector.showHeader, projectorShowFooter: projector.showFooter,
      projectorColumns: projector.columns,
    }),
    [mode, boxes, isConnected, isConnecting, fullSyncedState, language, theme, projector]
  );
  useProjectorBroadcaster(syncPayload);
  return null;
}

function ModalHost() {
  const { openModal } = useShellUiState();
  const { closeModal } = useShellUiActions();
  if (!openModal) return null;
  return (
    <Suspense fallback={null}>
      {openModal === ModalId.Teams && <TeamManagerModal isOpen onClose={closeModal} />}
      {openModal === ModalId.Settings && <GeneralSettingsModal isOpen onClose={closeModal} />}
      {openModal === ModalId.Leaderboard && <StageLeaderboardModal isOpen onClose={closeModal} />}
    </Suspense>
  );
}

function OperatorShell() {
  const { isMasterPaused, hasAccessibility } = useGameSessionState();
  const { toggleMasterPause, grantAccessibility } = useGameSessionActions();
  const { isSidebarOpen } = useShellUiState();
  const { toggleSidebar } = useShellUiActions();

  useGlobalHotkeys({
    "mod+b": (e) => { e.preventDefault(); toggleSidebar(); },
    Space: (e) => { e.preventDefault(); toggleMasterPause(); },
    Escape: (e) => { if (isMasterPaused) { e.preventDefault(); toggleMasterPause(); } },
  });

  return (
    <div
      style={{ paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" }}
      className="flex flex-col h-screen min-h-[100dvh] w-screen bg-background text-foreground font-sans overflow-hidden"
    >
      <ProjectorSyncBridge />
      <IpadToolbar />
      <div className="flex flex-1 min-h-0 w-full overflow-hidden relative">
        <div className={`h-full transition-all duration-300 ease-in-out shrink-0 z-20 ${isSidebarOpen ? "w-80 opacity-100" : "w-0 opacity-0 overflow-hidden pointer-events-none"}`}>
          <Sidebar />
        </div>
        <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
          {hasAccessibility === false && <AccessibilityPermissionBanner onGrantPermission={grantAccessibility} />}
          <DeviceGrid />
        </div>
      </div>
      <ModalHost />
      <Console />
    </div>
  );
}

function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider><ConnectionProvider><DevicesProvider><TeamsProvider><GameSessionProvider><ShellUiProvider>{children}</ShellUiProvider></GameSessionProvider></TeamsProvider></DevicesProvider></ConnectionProvider></SettingsProvider>
  );
}

export default function OperatorApp() {
  return (
    <AppProviders>
      <OperatorShell />
    </AppProviders>
  );
}
