import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { 
  Terminal as TerminalIcon, 
  Cpu, 
  Battery, 
  Lock, 
  Unlock, 
  RefreshCw, 
  Link, 
  Unlink, 
  Sliders, 
  Keyboard, 
  Zap
} from "lucide-react";

interface ButtonBox {
  id: number;
  name: string;
  battery: number; // 0-100%
  color: string;   // Hex string
  isLocked: boolean;
  lastEvent: string;
  lastEventTime: string;
}

function App() {
  // Serial Connection States
  const [ports, setPorts] = useState<string[]>([]);
  const [selectedPort, setSelectedPort] = useState<string>("");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  
  // Console Log States
  const [logs, setLogs] = useState<string[]>([
    "System: Welcome to Antigravity Hub.",
    "System: Ready to scan serial ports."
  ]);
  
  // Dynamic Registered Button Boxes
  const [boxes, setBoxes] = useState<ButtonBox[]>([
    {
      id: 1,
      name: "Default Box 1",
      battery: 89,
      color: "#007acc",
      isLocked: false,
      lastEvent: "IDLE",
      lastEventTime: "None"
    }
  ]);
  
  // Hotkey mapping storage
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({
    1: "Cmd+Space"
  });
  
  // Hotkey Recording State
  const [recordingBoxId, setRecordingBoxId] = useState<number | null>(null);
  const [recordingBuffer, setRecordingBuffer] = useState<string>("");

  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Add a message to the UI developer console
  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
  };

  // Scroll console to bottom
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  // Load hotkeys and scan ports on startup
  useEffect(() => {
    scanPorts();
    loadHotkeys();

    // Listen for Button Box ESP-NOW events forwarded via Serial
    const setupListeners = async () => {
      const unlistenButton = await listen<{ box_id: number; status: string }>(
        "button-event",
        (event) => {
          const { box_id, status } = event.payload;
          const time = new Date().toLocaleTimeString();
          
          addLog(`RX Serial event: BOX_ID:${box_id} -> STATUS:${status}`);

          // Update or dynamically register box
          setBoxes((prev) => {
            const exists = prev.some((b) => b.id === box_id);
            if (!exists) {
              addLog(`Discovery: Automatically registered Box ID ${box_id}`);
              return [
                ...prev,
                {
                  id: box_id,
                  name: `Button Box ${box_id}`,
                  battery: 100, // New boxes start at full mock charge
                  color: "#007acc",
                  isLocked: status === "LOCKED",
                  lastEvent: status,
                  lastEventTime: time
                }
              ];
            } else {
              return prev.map((b) => 
                b.id === box_id 
                  ? { ...b, lastEvent: status, lastEventTime: time, isLocked: status === "LOCKED" ? true : b.isLocked } 
                  : b
              );
            }
          });

          // Flash UI visual indicator
          const element = document.getElementById(`box-card-${box_id}`);
          if (element) {
            const originalBg = element.className;
            if (status === "PRESSED") {
              element.className = `${originalBg} ring-2 ring-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]`;
              setTimeout(() => {
                element.className = originalBg;
              }, 600);
            } else {
              element.className = `${originalBg} ring-2 ring-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]`;
              setTimeout(() => {
                element.className = originalBg;
              }, 600);
            }
          }
        }
      );

      const unlistenDisconnect = await listen("serial-disconnected", () => {
        setIsConnected(false);
        addLog("Error: Serial dongle disconnected from macOS Host.");
      });

      return () => {
        unlistenButton();
        unlistenDisconnect();
      };
    };

    const unsubscribe = setupListeners();
    return () => {
      unsubscribe.then((unsub) => unsub());
    };
  }, []);

  const scanPorts = async () => {
    try {
      addLog("Scanning active USB serial devices...");
      const available: string[] = await invoke("list_serial_ports");
      setPorts(available);
      if (available.length > 0) {
        setSelectedPort(available[0]);
        addLog(`Discovered ${available.length} potential receiver(s).`);
      } else {
        addLog("No active USB serial bridges detected. Ensure dongle is plugged in.");
      }
    } catch (e: any) {
      addLog(`Scan failed: ${e.toString()}`);
    }
  };

  const loadHotkeys = async () => {
    try {
      const mappings: Record<number, string> = await invoke("get_hotkey_map");
      if (Object.keys(mappings).length > 0) {
        setHotkeys(mappings);
      }
    } catch (e: any) {
      addLog(`Failed to load hotkeys: ${e.toString()}`);
    }
  };

  const toggleConnection = async () => {
    if (isConnected) {
      try {
        await invoke("disconnect_serial_port");
        setIsConnected(false);
        addLog("Disconnected from serial port.");
      } catch (e: any) {
        addLog(`Disconnect error: ${e.toString()}`);
      }
    } else {
      if (!selectedPort) {
        addLog("Please select a valid port first.");
        return;
      }
      setIsConnecting(true);
      addLog(`Opening port ${selectedPort} at 115200 baud...`);
      try {
        const res: string = await invoke("connect_serial_port", { portName: selectedPort });
        setIsConnected(true);
        addLog(res);
      } catch (e: any) {
        addLog(`Connection failed: ${e.toString()}`);
      } finally {
        setIsConnecting(false);
      }
    }
  };

  const handleColorChange = async (boxId: number, hexColor: string) => {
    // Update local state
    setBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, color: hexColor } : b))
    );

    // Convert hex (#RRGGBB) to RGB
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);

    const cmd = `SET_COLOR:${boxId}:${r},${g},${b}`;
    addLog(`TX Command: ${cmd}`);

    if (isConnected) {
      try {
        await invoke("send_serial_cmd", { cmd });
      } catch (e: any) {
        addLog(`Failed to send command: ${e.toString()}`);
      }
    } else {
      addLog("Warning: Config cached locally. Connect serial to sync with receiver.");
    }
  };

  const toggleLock = async (boxId: number) => {
    let targetLocked = false;
    setBoxes((prev) =>
      prev.map((b) => {
        if (b.id === boxId) {
          targetLocked = !b.isLocked;
          return { ...b, isLocked: targetLocked };
        }
        return b;
      })
    );

    const cmd = `${targetLocked ? "LOCK" : "UNLOCK"}:${boxId}`;
    addLog(`TX Command: ${cmd}`);

    if (isConnected) {
      try {
        await invoke("send_serial_cmd", { cmd });
      } catch (e: any) {
        addLog(`Failed to send lock command: ${e.toString()}`);
      }
    } else {
      addLog("Warning: Lock state cached. Connect serial to sync with receiver.");
    }
  };

  // Hotkey Recorder capture logic
  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.preventDefault();
    if (recordingBoxId === null) return;

    const parts: string[] = [];
    if (e.metaKey) parts.push("Cmd");
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    const key = e.key;
    if (
      key !== "Meta" &&
      key !== "Control" &&
      key !== "Alt" &&
      key !== "Shift"
    ) {
      parts.push(key.toUpperCase());
    }

    const val = parts.join("+");
    setRecordingBuffer(val);
  };

  const saveHotkey = async (boxId: number) => {
    if (!recordingBuffer) {
      setRecordingBoxId(null);
      return;
    }
    
    try {
      await invoke("update_hotkey_map", { boxId, hotkey: recordingBuffer });
      setHotkeys((prev) => ({ ...prev, [boxId]: recordingBuffer }));
      addLog(`Mapped Box ${boxId} -> Key Action: [${recordingBuffer}]`);
    } catch (e: any) {
      addLog(`Hotkey save failed: ${e.toString()}`);
    } finally {
      setRecordingBoxId(null);
      setRecordingBuffer("");
    }
  };

  return (
    <div className="flex h-screen w-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      {/* Sidebar - macOS Utility Pane */}
      <aside className="w-80 glass flex flex-col justify-between border-r border-zinc-800/80">
        <div className="p-5 flex flex-col gap-5 overflow-y-auto">
          {/* Logo / Header */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Zap className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="font-semibold text-sm tracking-wide text-zinc-200">ANTIGRAVITY</h1>
              <p className="text-[10px] text-zinc-500 font-mono">MACRO ROUTER V2.0</p>
            </div>
          </div>

          <hr className="border-zinc-800" />

          {/* Serial Port Section */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">USB Receiver Port</span>
              <button 
                onClick={scanPorts}
                className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors"
                title="Rescan USB ports"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <select
              value={selectedPort}
              onChange={(e) => setSelectedPort(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-xs text-zinc-300 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-transparent transition-all"
              disabled={isConnected}
            >
              {ports.length === 0 ? (
                <option value="">No ports found</option>
              ) : (
                ports.map((port) => (
                  <option key={port} value={port}>{port}</option>
                ))
              )}
            </select>

            <button
              onClick={toggleConnection}
              disabled={isConnecting}
              className={`w-full flex items-center justify-center gap-2 p-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                isConnected
                  ? "bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700"
                  : "bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg shadow-sky-500/10"
              }`}
            >
              {isConnected ? (
                <>
                  <Unlink className="w-3.5 h-3.5" /> Disconnect Dongle
                </>
              ) : (
                <>
                  <Link className="w-3.5 h-3.5" /> {isConnecting ? "Connecting..." : "Connect Receiver"}
                </>
              )}
            </button>

            {/* Connection Status indicator */}
            <div className="flex items-center gap-2 mt-2 px-1 text-xs">
              <div className={`w-2 h-2 rounded-full ${isConnected ? "bg-emerald-500 animate-ping" : "bg-zinc-600"}`} />
              <span className={isConnected ? "text-emerald-400 font-medium" : "text-zinc-500"}>
                {isConnected ? "Receiver Connected (115200)" : "Inactive"}
              </span>
            </div>
          </div>

          <hr className="border-zinc-800" />

          {/* Quick Info / Hardware Docs */}
          <div className="flex flex-col gap-2.5 text-xs text-zinc-400">
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">Ecosystem Pins</span>
            <div className="bg-zinc-900/60 rounded-lg p-3 border border-zinc-800/80 flex flex-col gap-1.5 font-mono text-[11px]">
              <div className="flex justify-between">
                <span>Onboard LED:</span>
                <span className="text-sky-400">GPIO 8</span>
              </div>
              <div className="flex justify-between">
                <span>BOOT Button:</span>
                <span className="text-sky-400">GPIO 9</span>
              </div>
              <div className="flex justify-between">
                <span>Receiver MAC:</span>
                <span className="text-zinc-500">DE:AD:BE...</span>
              </div>
            </div>
          </div>
        </div>

        {/* Developer Console Logs */}
        <div className="p-4 border-t border-zinc-800/80 bg-black/40 h-64 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-2">
            <TerminalIcon className="w-3.5 h-3.5 text-zinc-500" />
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider font-mono">Live Serial Console</span>
          </div>
          <div className="flex-1 overflow-y-auto font-mono text-[10px] text-zinc-400 flex flex-col gap-1 pr-1">
            {logs.map((log, index) => (
              <div key={index} className="leading-relaxed break-all">
                {log}
              </div>
            ))}
            <div ref={consoleEndRef} />
          </div>
        </div>
      </aside>

      {/* Main Dashboard Panel */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto p-8">
        <header className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">Interactive Devices</h2>
            <p className="text-xs text-zinc-500 mt-1">Configure wireless button boxes connected to the active ESP32 hub</p>
          </div>
          
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>Active Nodes: {boxes.length}</span>
          </div>
        </header>

        {/* Device Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {boxes.map((box) => (
            <div
              id={`box-card-${box.id}`}
              key={box.id}
              className="bg-zinc-900/40 rounded-2xl border border-zinc-850 p-5 flex flex-col justify-between gap-5 transition-all duration-300 hover:border-zinc-700/60 hover:shadow-lg hover:shadow-black/20"
            >
              {/* Card Header */}
              <div className="flex justify-between items-start">
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold text-zinc-200 text-sm">{box.name}</h3>
                  <span className="font-mono text-[10px] text-zinc-500">Box Hardware ID: {box.id}</span>
                </div>
                
                {/* Battery Status */}
                <div className="flex items-center gap-1.5 text-zinc-400 bg-zinc-950 px-2 py-0.5 rounded text-[10px] border border-zinc-800 font-mono">
                  <Battery className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{box.battery}%</span>
                </div>
              </div>

              {/* Status Info */}
              <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Lock Status:</span>
                  <span className={`font-semibold flex items-center gap-1 ${box.isLocked ? "text-red-400" : "text-emerald-400"}`}>
                    {box.isLocked ? (
                      <>
                        <Lock className="w-3 h-3" /> Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" /> Enabled
                      </>
                    )}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-zinc-500">Last Broadcast:</span>
                  <span className="font-mono text-[11px] text-zinc-300">
                    {box.lastEvent} ({box.lastEventTime})
                  </span>
                </div>
              </div>

              {/* Configurations Form */}
              <div className="flex flex-col gap-3.5 border-t border-zinc-800/80 pt-4">
                {/* Color Pick Control */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-sky-400" /> Idle color
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={box.color}
                      onChange={(e) => handleColorChange(box.id, e.target.value)}
                      className="w-7 h-7 bg-transparent border-0 rounded cursor-pointer [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-zinc-800"
                    />
                    <span className="font-mono text-[11px] uppercase text-zinc-400">{box.color}</span>
                  </div>
                </div>

                {/* Hotkey Configuration */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5 text-sky-400" /> Macro Action
                  </span>
                  {recordingBoxId === box.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        placeholder="Press hotkey..."
                        onKeyDown={handleKeyDown}
                        value={recordingBuffer}
                        readOnly
                        className="bg-zinc-950 border border-sky-500 rounded p-1 text-[11px] w-24 text-center font-mono focus:outline-none"
                      />
                      <button
                        onClick={() => saveHotkey(box.id)}
                        className="bg-sky-600 hover:bg-sky-500 text-white rounded px-2 py-1 text-[10px] font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setRecordingBoxId(box.id);
                        setRecordingBuffer(hotkeys[box.id] || "");
                      }}
                      className="bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700 rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors"
                    >
                      {hotkeys[box.id] || "Record Key"}
                    </button>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 mt-1">
                <button
                  onClick={() => toggleLock(box.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    box.isLocked
                      ? "bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border-zinc-700"
                      : "bg-red-950/20 hover:bg-red-950/40 text-red-400 border-red-900/60"
                  }`}
                >
                  {box.isLocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> Unlock Box
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Lock Macro
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default App;
