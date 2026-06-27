import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface ButtonBox {
  id: number;
  name: string;
  color: string;
  isLocked: boolean;
  lastEvent: string;
  lastEventTime: string;
}

export function useSerialHub() {
  const [ports, setPorts] = useState<string[]>([]);
  const [selectedPort, setSelectedPort] = useState<string>("");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  
  const [lastPingTime, setLastPingTime] = useState<number | null>(null);
  const [showRawLogs, setShowRawLogs] = useState<boolean>(false);
  const [hasAccessibilityPermission, setHasAccessibilityPermission] = useState<boolean | null>(null);
  
  
  const showRawLogsRef = useRef(showRawLogs);
  useEffect(() => {
    showRawLogsRef.current = showRawLogs;
  }, [showRawLogs]);
  
  const [logs, setLogs] = useState<string[]>([
    "System: Welcome to Quest Hub.",
    "System: Ready to scan serial ports."
  ]);
  
  const [boxes, setBoxes] = useState<ButtonBox[]>([]);
  
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({});

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
  };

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

  const checkAccessibilityPermission = async () => {
    try {
      const trusted: boolean = await invoke("has_accessibility_permission");
      setHasAccessibilityPermission(trusted);
    } catch (e) {
      console.error("Failed to check accessibility permission:", e);
    }
  };

  const openAccessibilitySettings = async () => {
    try {
      await invoke("open_accessibility_settings");
    } catch (e) {
      console.error("Failed to open accessibility settings:", e);
    }
  };

  useEffect(() => {
    scanPorts();
    loadHotkeys();
    checkAccessibilityPermission();

    // Check accessibility status every 3 seconds to auto-detect permission changes
    const permInterval = setInterval(() => {
      checkAccessibilityPermission();
    }, 3000);

    const setupListeners = async () => {

      const unlistenButton = await listen<{ box_id: number; status: string }>(
        "button-event",
        (event) => {
          const { box_id, status } = event.payload;
          const time = new Date().toLocaleTimeString();
          
          addLog(`RX Serial event: BOX_ID:${box_id} -> STATUS:${status}`);

          setBoxes((prev) => {
            const exists = prev.some((b) => b.id === box_id);
            if (!exists) {
              addLog(`Discovery: Automatically registered Box ID ${box_id}`);
              return [
                ...prev,
                {
                  id: box_id,
                  name: `Button Box ${box_id}`,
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

          // Trigger brief UI flash on target card
          const element = document.getElementById(`box-card-${box_id}`);
          if (element) {
            const originalBg = element.className;
            if (status === "PRESSED") {
              element.className = `${originalBg} ring-2 ring-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]`;
              setTimeout(() => { element.className = originalBg; }, 600);
            } else {
              element.className = `${originalBg} ring-2 ring-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]`;
              setTimeout(() => { element.className = originalBg; }, 600);
            }
          }
        }
      );

      const unlistenRx = await listen<string>("serial-rx", (event) => {
        const rawLine = event.payload;
        setLastPingTime(Date.now());
        
        const isHeartbeat = rawLine.includes("listening") || rawLine.includes("heartbeat");
        if (showRawLogsRef.current) {
          addLog(`RX: ${rawLine}`);
        } else if (!isHeartbeat && (rawLine.startsWith("SYSTEM_MSG:") || rawLine.startsWith("ERROR:"))) {
          addLog(`System: ${rawLine.replace("SYSTEM_MSG:", "")}`);
        }
      });

      const unlistenDisconnect = await listen("serial-disconnected", () => {
        setIsConnected(false);
        addLog("Error: Serial dongle disconnected from macOS Host.");
      });

      return () => {
        unlistenButton();
        unlistenRx();
        unlistenDisconnect();
      };
    };

    const unsubscribe = setupListeners();
    return () => {
      clearInterval(permInterval);
      unsubscribe.then((unsub) => unsub());
    };
  }, []);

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
    setBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, color: hexColor } : b))
    );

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

  const saveHotkey = async (boxId: number, hotkey: string) => {
    try {
      await invoke("update_hotkey_map", { boxId, hotkey });
      setHotkeys((prev) => ({ ...prev, [boxId]: hotkey }));
      addLog(`Mapped Box ${boxId} -> Key Action: [${hotkey}]`);
    } catch (e: any) {
      addLog(`Hotkey save failed: ${e.toString()}`);
    }
  };

  return {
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
    addLog,
    lastPingTime,
    showRawLogs,
    setShowRawLogs,
    hasAccessibilityPermission,
    checkAccessibilityPermission,
    openAccessibilitySettings
  };
}
