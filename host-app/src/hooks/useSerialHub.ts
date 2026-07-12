import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export enum OperatingMode {
  Simple = 0,
  FirstWin = 1,
  PressAll = 2,
  ColorMatch = 3
}

export enum RoundStatus {
  Idle = "IDLE",
  Active = "ACTIVE",
  Checking = "CHECKING",
  Finished = "FINISHED",
  AllPressed = "ALL_PRESSED"
}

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
  
  // Operating Modes State
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);
  const [roundStatus, setRoundStatus] = useState<RoundStatus>(RoundStatus.Active);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [timers, setTimers] = useState<Record<number, number>>({});
  const [targetBoxId, setTargetBoxId] = useState<number | null>(null);
  const [roundResult, setRoundResult] = useState<"SUCCESS" | "FAILED" | null>(null);
  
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

  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const roundStatusRef = useRef(roundStatus);
  useEffect(() => {
    roundStatusRef.current = roundStatus;
  }, [roundStatus]);

  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Tick timers at 10ms resolution for active buttons in round modes
  useEffect(() => {
    if (!isConnected) return;

    const interval = setInterval(() => {
      if (modeRef.current !== OperatingMode.Simple && roundStatusRef.current === RoundStatus.Active) {
        setTimers((prev) => {
          const next = { ...prev };
          boxesRef.current.forEach((box) => {
            if (!box.isLocked && box.lastEvent !== "PRESSED" && box.lastEvent !== "SUCCESS") {
              next[box.id] = (next[box.id] || 0) + 10;
            }
          });
          return next;
        });
      }
    }, 10);

    return () => clearInterval(interval);
  }, [isConnected]);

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

          if (status === "UNREGISTERED") {
            setBoxes((prev) => prev.filter((b) => b.id !== box_id));
            setTimers((prev) => {
              const next = { ...prev };
              delete next[box_id];
              return next;
            });
            return;
          }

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
                  isLocked: status === "LOCKED" || status === "SUCCESS",
                  lastEvent: status,
                  lastEventTime: time
                }
              ];
            } else {
              return prev.map((b) => 
                b.id === box_id 
                  ? { 
                      ...b, 
                      lastEvent: status, 
                      lastEventTime: time, 
                      isLocked: status === "LOCKED" || status === "SUCCESS" ? true : (status === "IDLE" ? false : b.isLocked)
                    } 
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
            } else if (status === "LOCKED") {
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

        // Parse operating modes and round statuses from serial output
        if (rawLine.startsWith("CURRENT_MODE:")) {
          const parsedMode = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(parsedMode)) {
            setMode(parsedMode as OperatingMode);
          }
        } else if (rawLine.startsWith("ROUND_STATUS:")) {
          const statusStr = rawLine.substring("ROUND_STATUS:".length);
          if (statusStr.startsWith("CHECKING:WINNER:")) {
            const wId = parseInt(statusStr.split(":")[2], 10);
            setRoundStatus(RoundStatus.Checking);
            setWinnerId(wId);
          } else if (statusStr.startsWith("FINISHED:WINNER:")) {
            const wId = parseInt(statusStr.split(":")[2], 10);
            setRoundStatus(RoundStatus.Finished);
            setWinnerId(wId);
            setRoundResult("SUCCESS");
          } else if (statusStr === "FINISHED:FAILED" || statusStr === "FINISHED") {
            setRoundStatus(RoundStatus.Finished);
            setWinnerId(null);
            setRoundResult(statusStr === "FINISHED" ? null : "FAILED");
          } else {
            const mappedStatus = statusStr as RoundStatus;
            setRoundStatus(mappedStatus);
            if (
              mappedStatus === RoundStatus.Active ||
              mappedStatus === RoundStatus.Idle ||
              mappedStatus === RoundStatus.AllPressed ||
              mappedStatus === RoundStatus.Finished
            ) {
              setWinnerId(null);
              if (mappedStatus === RoundStatus.Active) {
                setRoundResult(null);
              }
            }
          }
        } else if (rawLine.startsWith("TARGET_BOX:")) {
          const tId = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(tId)) {
            setTargetBoxId(tId);
          }
        } else if (rawLine.startsWith("BOX_ID:")) {
          // Parse color update: BOX_ID:1:COLOR:255,0,255 or BOX_ID:1:STATUS:PRESSED
          const colorParts = rawLine.split(":");
          if (colorParts.length === 4 && colorParts[0] === "BOX_ID" && colorParts[2] === "COLOR") {
            const boxId = parseInt(colorParts[1], 10);
            const rgb = colorParts[3].split(",");
            if (rgb.length === 3) {
              const r = parseInt(rgb[0], 10);
              const g = parseInt(rgb[1], 10);
              const b = parseInt(rgb[2], 10);
              const hexColor = "#" + [r, g, b].map(x => {
                const hex = x.toString(16);
                return hex.length === 1 ? "0" + hex : hex;
              }).join("");
              
              setBoxes((prev) =>
                prev.map((box) => box.id === boxId ? { ...box, color: hexColor } : box)
              );
            }
          }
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

  // Dry Helper to transmit serial commands and handle status logging
  const transmitCommand = async (cmd: string, errorPrefix: string) => {
    addLog(`TX Command: ${cmd}`);
    if (isConnected) {
      try {
        await invoke("send_serial_cmd", { cmd });
      } catch (e: any) {
        addLog(`${errorPrefix}: ${e.toString()}`);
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

    await transmitCommand(`SET_COLOR:${boxId}:${r},${g},${b}`, "Failed to change color");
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

    await transmitCommand(`${targetLocked ? "LOCK" : "UNLOCK"}:${boxId}`, "Failed to toggle lock");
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

  const handleModeChange = async (newMode: OperatingMode) => {
    setMode(newMode);
    await transmitCommand(`SET_MODE:${newMode}`, "Failed to change mode");
  };

  const startRound = async () => {
    setTimers({});
    setTargetBoxId(null);
    setRoundResult(null);
    await transmitCommand("START_ROUND", "Failed to start round");
  };

  const successRound = async () => {
    await transmitCommand("ROUND_SUCCESS", "Failed to approve round");
  };

  const skipRound = async () => {
    await transmitCommand("ROUND_SKIP", "Failed to skip round");
  };

  const resetRound = async () => {
    setTimers({});
    setTargetBoxId(null);
    setRoundResult(null);
    await transmitCommand("RESET_ROUND", "Failed to reset round");
  };

  const unregisterDevice = async (boxId: number) => {
    await transmitCommand(`UNREGISTER:${boxId}`, "Failed to unregister device");
    if (!isConnected) {
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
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
    openAccessibilitySettings,
    
    // Operating modes states & functions
    mode,
    roundStatus,
    winnerId,
    timers,
    targetBoxId,
    roundResult,
    handleModeChange,
    startRound,
    successRound,
    skipRound,
    resetRound,
    unregisterDevice
  };
}
