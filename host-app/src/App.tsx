import { useSerialHub } from "./hooks/useSerialHub";
import { useI18n } from "./hooks/useI18n";
import { Sidebar } from "./components/Sidebar";
import { DeviceGrid } from "./components/DeviceGrid";

function App() {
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
    setShowRawLogs
  } = useSerialHub();

  const { language, setLanguage, t } = useI18n();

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

      <DeviceGrid
        boxes={boxes}
        hotkeys={hotkeys}
        onColorChange={handleColorChange}
        onToggleLock={toggleLock}
        onSaveHotkey={saveHotkey}
        t={t}
      />
    </div>
  );
}

export default App;
