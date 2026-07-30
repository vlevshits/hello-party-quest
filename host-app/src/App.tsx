import { useSerialConnection } from "./hooks/useSerialConnection";
import { useButtonBox } from "./hooks/useButtonBox";
import { useProjectorSync } from "./hooks/useProjectorSync";
import { useAccessibilityPermission } from "./hooks/useAccessibilityPermission";
import { useI18n } from "./hooks/useI18n";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";
import { ProjectorView } from "./components/ProjectorView";
import { AccessibilityPermissionBanner } from "./components/AccessibilityPermissionBanner";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  const connection = useSerialConnection();
  const buttonBox = useButtonBox();
  const accessibility = useAccessibilityPermission();

  useProjectorSync(isProjector, {
    mode: buttonBox.mode,
    setMode: buttonBox.setMode,
    boxes: buttonBox.boxes,
    setBoxes: buttonBox.setBoxes,
    isConnected: connection.isConnected,
    setIsConnected: connection.setIsConnected,
    isConnecting: connection.isConnecting,
    setIsConnecting: connection.setIsConnecting
  });

  const { language, setLanguage, t } = useI18n();

  if (isProjector) {
    return (
      <ProjectorView
        mode={buttonBox.mode}
        boxes={buttonBox.boxes}
        language={language}
        t={t}
        isConnected={connection.isConnected}
      />
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      <Sidebar
        ports={connection.ports}
        selectedPort={connection.selectedPort}
        setSelectedPort={connection.setSelectedPort}
        isConnected={connection.isConnected}
        isConnecting={connection.isConnecting}
        toggleConnection={connection.toggleConnection}
        scanPorts={connection.scanPorts}
        logs={connection.logs}
        lastPingTime={connection.lastPingTime}
        showRawLogs={connection.showRawLogs}
        setShowRawLogs={connection.setShowRawLogs}
        language={language}
        setLanguage={setLanguage}
        t={t}
      />

      <div className="flex flex-col flex-1 overflow-hidden">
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
          unregisterDevice={buttonBox.unregisterDevice}
          onResetAllDevices={buttonBox.resetAllDevices}
          t={t}
          language={language}
          mode={buttonBox.mode}
          handleModeChange={buttonBox.handleModeChange}
        />
      </div>
    </div>
  );
}

export default App;
