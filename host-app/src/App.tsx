import { useSerialHub } from "./hooks/useSerialHub";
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
  } = useSerialHub();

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
      />

      <DeviceGrid
        boxes={boxes}
        hotkeys={hotkeys}
        onColorChange={handleColorChange}
        onToggleLock={toggleLock}
        onSaveHotkey={saveHotkey}
      />
    </div>
  );
}

export default App;
