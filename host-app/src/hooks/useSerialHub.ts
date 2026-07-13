import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export enum OperatingMode {
  Simple          = 0,
  FirstWin        = 1,
  PressAll        = 2,
  ColorMatch      = 3,
  Simon           = 4,
  HotPotato       = 5,
  FastestFinger   = 6,
  WhackMole       = 7,
  Elimination     = 8
}

export enum RoundStatus {
  Idle        = "IDLE",
  Active      = "ACTIVE",
  Checking    = "CHECKING",
  Finished    = "FINISHED",
  AllPressed  = "ALL_PRESSED",
  Waiting     = "WAITING"   // Fastest Finger get-ready phase
}

export interface ButtonBox {
  id: number;
  name: string;
  color: string;
  isLocked: boolean;
  lastEvent: string;
  lastEventTime: string;
}

export function useSerialHub(isProjector: boolean = false) {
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

  // Simon Says
  const [simonSequence, setSimonSequence] = useState<number[]>([]);
  const [simonCurrentStep, setSimonCurrentStep] = useState<number>(0);
  const [simonPhase, setSimonPhase] = useState<"idle" | "playback" | "player">("idle");
  const [simonStartSteps, setSimonStartSteps] = useState<number>(3);
  const [simonGrowSteps, setSimonGrowSteps] = useState<boolean>(true);
  const [simonRound, setSimonRound] = useState<number>(0);

  // Hot Potato
  const [hotBoxId, setHotBoxId] = useState<number | null>(null);

  // Fastest Finger
  const [ffPhase, setFfPhase] = useState<"idle" | "waiting" | "active" | "finished">("idle");
  const [ffDisqualified, setFfDisqualified] = useState<number[]>([]);
  const [ffReactionMs, setFfReactionMs] = useState<number | null>(null);
  const ffGoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ffGoStartRef = useRef<number>(0);

  // Whack-a-Mole
  const [moleBoxId, setMoleBoxId] = useState<number | null>(null);
  const [moleScore, setMoleScore] = useState<number>(0);
  const [moleMisses, setMoleMisses] = useState<number>(0);
  const [moleScoreLimit, setMoleScoreLimit] = useState<number>(10);
  const [moleTimeLimit, setMoleTimeLimit] = useState<number>(60);
  const [moleInterval, setMoleInterval] = useState<number>(2.0); // timeout per mole in seconds
  const [moleTimeRemaining, setMoleTimeRemaining] = useState<number>(60);
  const moleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const molePerMoleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const moleScoreLimitRef = useRef(moleScoreLimit);
  useEffect(() => {
    moleScoreLimitRef.current = moleScoreLimit;
  }, [moleScoreLimit]);

  const moleTimeLimitRef = useRef(moleTimeLimit);
  useEffect(() => {
    moleTimeLimitRef.current = moleTimeLimit;
  }, [moleTimeLimit]);

  const moleIntervalRef = useRef(moleInterval);
  useEffect(() => {
    moleIntervalRef.current = moleInterval;
  }, [moleInterval]);

  // Elimination
  const [elimPressTimestamps, setElimPressTimestamps] = useState<Record<number, number>>({});
  const [elimEliminatedIds, setElimEliminatedIds] = useState<number[]>([]);
  const [elimRound, setElimRound] = useState<number>(0);
  const [elimWinnerId, setElimWinnerId] = useState<number | null>(null);
  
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
      const nonTimedModes = [
        OperatingMode.Simon, OperatingMode.HotPotato,
        OperatingMode.FastestFinger, OperatingMode.WhackMole, OperatingMode.Elimination
      ];
      if (!nonTimedModes.includes(modeRef.current) &&
          modeRef.current !== OperatingMode.Simple &&
          roundStatusRef.current === RoundStatus.Active) {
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
    if (isProjector) return;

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
            } else if (status === "LOCKED" || status === "DISQUALIFIED") {
              element.className = `${originalBg} ring-2 ring-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]`;
              setTimeout(() => { element.className = originalBg; }, 600);
            }
          }
          // Track Fastest Finger disqualified list
          if (status === "DISQUALIFIED") {
            setFfDisqualified(prev => prev.includes(box_id) ? prev : [...prev, box_id]);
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
          if (!isNaN(tId)) setTargetBoxId(tId);
        } else if (rawLine.startsWith("HOT_BOX:")) {
          const hId = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(hId)) setHotBoxId(hId);
        } else if (rawLine.startsWith("SIMON_STEP:")) {
          const step = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(step)) setSimonCurrentStep(step);
        } else if (rawLine === "SIMON_PLAYER_TURN") {
          setSimonPhase("player");
          setSimonCurrentStep(0);
        } else if (rawLine.startsWith("MOLE_BOX:")) {
          const mId = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(mId)) {
            setMoleBoxId(mId);
            if (molePerMoleTimerRef.current) clearTimeout(molePerMoleTimerRef.current);
            molePerMoleTimerRef.current = setTimeout(async () => {
              await transmitCommand("MOLE_TIMEOUT", "Failed to timeout mole");
            }, moleIntervalRef.current * 1000);
          }
        } else if (rawLine === "MOLE_HIT") {
          if (molePerMoleTimerRef.current) {
            clearTimeout(molePerMoleTimerRef.current);
            molePerMoleTimerRef.current = null;
          }
          setMoleScore(prev => {
            const nextScore = prev + 1;
            if (moleScoreLimitRef.current > 0 && nextScore >= moleScoreLimitRef.current) {
              setRoundStatus(RoundStatus.Finished);
              setRoundResult("SUCCESS");
              transmitCommand("RESET_ROUND", "Mole score limit reached").catch(console.error);
            } else {
              setTimeout(async () => {
                if (roundStatusRef.current === RoundStatus.Active) {
                  await transmitCommand("MOLE_NEXT", "Failed to send next mole");
                }
              }, 500);
            }
            return nextScore;
          });
          setMoleBoxId(null);
        } else if (rawLine === "MOLE_MISSED") {
          if (molePerMoleTimerRef.current) {
            clearTimeout(molePerMoleTimerRef.current);
            molePerMoleTimerRef.current = null;
          }
          setMoleMisses(prev => prev + 1);
          setMoleBoxId(null);
          setTimeout(async () => {
            if (roundStatusRef.current === RoundStatus.Active) {
              await transmitCommand("MOLE_NEXT", "Failed to send next mole");
            }
          }, 500);
        } else if (rawLine.startsWith("MOLE_WRONG:")) {
          const wId = parseInt(rawLine.split(":")[1], 10);
          // Unlock after 1.5s penalty
          setTimeout(() => {
            invoke("send_serial_cmd", { cmd: `UNLOCK:${wId}` }).catch(console.error);
          }, 1500);
        } else if (rawLine.startsWith("ELIM_ROUND:")) {
          const r = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(r)) setElimRound(r);
        } else if (rawLine.startsWith("ELIM_ELIMINATED:")) {
          const eId = parseInt(rawLine.split(":")[1], 10);
          if (!isNaN(eId)) setElimEliminatedIds(prev => [...prev, eId]);
        } else if (rawLine === "ELIM_NEXT_ROUND") {
          // Host resets for next elimination round
          setElimPressTimestamps({});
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
          } else if (colorParts.length >= 4 && colorParts[0] === "BOX_ID" && colorParts[2] === "PRESS_TIME") {
            // Elimination / Fastest Finger press timestamp
            const boxId = parseInt(colorParts[1], 10);
            const ms = parseInt(colorParts[3], 10);
            if (!isNaN(boxId) && !isNaN(ms)) {
              setElimPressTimestamps(prev => ({ ...prev, [boxId]: ms }));
              if (modeRef.current === OperatingMode.FastestFinger) {
                const elapsed = ffGoStartRef.current > 0 ? Date.now() - ffGoStartRef.current : null;
                if (elapsed !== null) setFfReactionMs(elapsed);
              }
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
    // Reset all new-mode state
    setRoundStatus(RoundStatus.Idle);
    setWinnerId(null);
    setRoundResult(null);
    setTimers({});
    setTargetBoxId(null);
    setHotBoxId(null);
    setFfPhase("idle");
    setFfDisqualified([]);
    setFfReactionMs(null);
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setMoleTimeRemaining(moleTimeLimit);
    setSimonSequence([]);
    setSimonCurrentStep(0);
    setSimonPhase("idle");
    setSimonRound(0);
    setElimPressTimestamps({});
    setElimEliminatedIds([]);
    setElimRound(0);
    setElimWinnerId(null);

    // Reset boxes state
    setBoxes((prev) =>
      prev.map((box) => ({
        ...box,
        isLocked: false,
        lastEvent: "IDLE"
      }))
    );

    if (ffGoTimerRef.current) { clearTimeout(ffGoTimerRef.current); ffGoTimerRef.current = null; }
    if (moleTimerRef.current) { clearInterval(moleTimerRef.current); moleTimerRef.current = null; }
    if (molePerMoleTimerRef.current) { clearTimeout(molePerMoleTimerRef.current); molePerMoleTimerRef.current = null; }
    await transmitCommand(`SET_MODE:${newMode}`, "Failed to change mode");
  };

  const startRound = async () => {
    setTimers({});
    setTargetBoxId(null);
    setRoundResult(null);
    setHotBoxId(null);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setElimPressTimestamps({});
    if (ffGoTimerRef.current) { clearTimeout(ffGoTimerRef.current); ffGoTimerRef.current = null; }
    if (moleTimerRef.current) { clearInterval(moleTimerRef.current); moleTimerRef.current = null; }
    if (molePerMoleTimerRef.current) { clearTimeout(molePerMoleTimerRef.current); molePerMoleTimerRef.current = null; }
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
    setHotBoxId(null);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setElimPressTimestamps({});
    if (ffGoTimerRef.current) { clearTimeout(ffGoTimerRef.current); ffGoTimerRef.current = null; }
    if (moleTimerRef.current) { clearInterval(moleTimerRef.current); moleTimerRef.current = null; }
    if (molePerMoleTimerRef.current) { clearTimeout(molePerMoleTimerRef.current); molePerMoleTimerRef.current = null; }
    await transmitCommand("RESET_ROUND", "Failed to reset round");
  };

  const resetSimonRound = async () => {
    if (simonSequence.length === 0) return;
    setSimonCurrentStep(0);
    setSimonPhase("playback");
    setRoundResult(null);
    setTimers({});
    if (ffGoTimerRef.current) { clearTimeout(ffGoTimerRef.current); ffGoTimerRef.current = null; }
    if (moleTimerRef.current) { clearInterval(moleTimerRef.current); moleTimerRef.current = null; }
    if (molePerMoleTimerRef.current) { clearTimeout(molePerMoleTimerRef.current); molePerMoleTimerRef.current = null; }
    await transmitCommand("START_ROUND", "Failed to start Simon round");
    await transmitCommand(`SIMON_START:${simonSequence.join(",")}`, "Failed to send Simon sequence");
  };

  const resetGame = async () => {
    // Reset round-level states
    setRoundStatus(RoundStatus.Idle);
    setWinnerId(null);
    setTimers({});
    setTargetBoxId(null);
    setRoundResult(null);
    setHotBoxId(null);
    setFfDisqualified([]);
    setFfReactionMs(null);
    setMoleBoxId(null);
    setMoleScore(0);
    setMoleMisses(0);
    setMoleTimeRemaining(moleTimeLimit);
    setElimPressTimestamps({});
    
    // Reset game/session-level states
    setSimonSequence([]);
    setSimonCurrentStep(0);
    setSimonPhase("idle");
    setSimonRound(0);
    setElimEliminatedIds([]);
    setElimRound(0);
    setElimWinnerId(null);
    setFfPhase("idle");

    // Reset boxes state
    setBoxes((prev) =>
      prev.map((box) => ({
        ...box,
        isLocked: false,
        lastEvent: "IDLE"
      }))
    );

    if (ffGoTimerRef.current) { clearTimeout(ffGoTimerRef.current); ffGoTimerRef.current = null; }
    if (moleTimerRef.current) { clearInterval(moleTimerRef.current); moleTimerRef.current = null; }
    if (molePerMoleTimerRef.current) { clearTimeout(molePerMoleTimerRef.current); molePerMoleTimerRef.current = null; }
    
    await transmitCommand(`SET_MODE:${mode}`, "Failed to reset game");
  };

  const unregisterDevice = async (boxId: number) => {
    await transmitCommand(`UNREGISTER:${boxId}`, "Failed to unregister device");
    if (!isConnected) {
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
    }
  };

  // ── Simon Says ──────────────────────────────────────────────────────────────
  const startSimonRound = async () => {
    // If the last round was not successful, or if we starting fresh, reset round counter to 1
    const isSuccess = roundResult === "SUCCESS";
    const newRound = isSuccess ? simonRound + 1 : 1;
    setSimonRound(newRound);
    
    const activeBoxIds = boxes.map(b => b.id);
    if (activeBoxIds.length === 0) return;
    
    const targetLength = simonGrowSteps ? simonStartSteps + (newRound - 1) : simonStartSteps;
    let seq: number[] = [];
    
    // If resetting/starting fresh (or if we don't have an existing sequence), generate a new base sequence
    if (newRound === 1 || simonSequence.length === 0) {
      let lastId = -1;
      for (let i = 0; i < targetLength; i++) {
        const candidates = activeBoxIds.filter(id => id !== lastId);
        const pickId = candidates.length > 0 
          ? candidates[Math.floor(Math.random() * candidates.length)] 
          : activeBoxIds[0];
        seq.push(pickId);
        lastId = pickId;
      }
    } else {
      // Growing sequence: keep existing sequence and append new random non-sequential elements
      seq = [...simonSequence];
      let lastId = seq[seq.length - 1];
      while (seq.length < targetLength) {
        const candidates = activeBoxIds.filter(id => id !== lastId);
        const pickId = candidates.length > 0 
          ? candidates[Math.floor(Math.random() * candidates.length)] 
          : activeBoxIds[0];
        seq.push(pickId);
        lastId = pickId;
      }
    }
    
    setSimonSequence(seq);
    setSimonCurrentStep(0);
    setSimonPhase("playback");
    setRoundResult(null);
    setTimers({});
    await transmitCommand("START_ROUND", "Failed to start Simon round");
    await transmitCommand(`SIMON_START:${seq.join(",")}`, "Failed to send Simon sequence");
  };

  const simonAdvance = async () => {
    await transmitCommand("SIMON_ADVANCE", "Failed to advance Simon");
  };

  // ── Fastest Finger ──────────────────────────────────────────────────────────
  const startFastestFinger = async () => {
    setFfPhase("waiting");
    setFfDisqualified([]);
    setFfReactionMs(null);
    setRoundResult(null);
    await transmitCommand("START_ROUND", "Failed to start Fastest Finger");
    // Random delay 1500–5000ms then send GO
    const delay = 1500 + Math.random() * 3500;
    ffGoTimerRef.current = setTimeout(async () => {
      setFfPhase("active");
      ffGoStartRef.current = Date.now();
      await transmitCommand("FASTEST_FINGER_GO", "Failed to send GO");
    }, delay);
  };

  // ── Whack-a-Mole ────────────────────────────────────────────────────────────
  const startWhackMole = async () => {
    setMoleScore(0);
    setMoleMisses(0);
    setMoleBoxId(null);
    setRoundResult(null);
    setMoleTimeRemaining(moleTimeLimit);
    await transmitCommand("START_ROUND", "Failed to start Whack-a-Mole");
    // Send first mole after short delay
    setTimeout(async () => {
      await transmitCommand("MOLE_NEXT", "Failed to send first mole");
    }, 800);
    // Countdown timer (if time limit > 0)
    if (moleTimeLimit > 0) {
      if (moleTimerRef.current) clearInterval(moleTimerRef.current);
      moleTimerRef.current = setInterval(() => {
        setMoleTimeRemaining(prev => {
          if (prev <= 1) {
            clearInterval(moleTimerRef.current!);
            moleTimerRef.current = null;
            setRoundStatus(RoundStatus.Finished);
            transmitCommand("RESET_ROUND", "Mole time expired");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const nextMole = async () => {
    await transmitCommand("MOLE_NEXT", "Failed to send next mole");
  };

  // ── Elimination ─────────────────────────────────────────────────────────────
  const elimEvaluate = async () => {
    // Find which box was slowest (highest press timestamp)
    const entries = Object.entries(elimPressTimestamps).map(([id, ts]) => ({ id: Number(id), ts }));
    if (entries.length === 0) return;
    entries.sort((a, b) => b.ts - a.ts); // descending
    const slowestId = entries[0].id;
    await transmitCommand(`ELIM_LOCK:${slowestId}`, "Failed to eliminate player");
  };

  const elimStartNextRound = async () => {
    setElimPressTimestamps({});
    await transmitCommand("START_ROUND", "Failed to start next Elimination round");
  };

  // ── Projector Synchronization Hooks ─────────────────────────────────────────

  // Projector: Listen for STATE_SYNC, update state
  useEffect(() => {
    if (!isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");
    
    channel.onmessage = (event) => {
      if (event.data && event.data.type === "STATE_SYNC") {
        const s = event.data.state;
        if (s.mode !== undefined) setMode(s.mode);
        if (s.roundStatus !== undefined) setRoundStatus(s.roundStatus);
        if (s.winnerId !== undefined) setWinnerId(s.winnerId);
        if (s.timers !== undefined) setTimers(s.timers);
        if (s.targetBoxId !== undefined) setTargetBoxId(s.targetBoxId);
        if (s.roundResult !== undefined) setRoundResult(s.roundResult);
        if (s.boxes !== undefined) setBoxes(s.boxes);
        
        // Simon Says
        if (s.simonSequence !== undefined) setSimonSequence(s.simonSequence);
        if (s.simonCurrentStep !== undefined) setSimonCurrentStep(s.simonCurrentStep);
        if (s.simonPhase !== undefined) setSimonPhase(s.simonPhase);
        if (s.simonRound !== undefined) setSimonRound(s.simonRound);
        
        // Hot Potato
        if (s.hotBoxId !== undefined) setHotBoxId(s.hotBoxId);
        
        // Fastest Finger
        if (s.ffPhase !== undefined) setFfPhase(s.ffPhase);
        if (s.ffDisqualified !== undefined) setFfDisqualified(s.ffDisqualified);
        if (s.ffReactionMs !== undefined) setFfReactionMs(s.ffReactionMs);
        
        // Whack-a-Mole
        if (s.moleBoxId !== undefined) setMoleBoxId(s.moleBoxId);
        if (s.moleScore !== undefined) setMoleScore(s.moleScore);
        if (s.moleMisses !== undefined) setMoleMisses(s.moleMisses);
        if (s.moleTimeRemaining !== undefined) setMoleTimeRemaining(s.moleTimeRemaining);
        
        // Elimination
        if (s.elimPressTimestamps !== undefined) setElimPressTimestamps(s.elimPressTimestamps);
        if (s.elimEliminatedIds !== undefined) setElimEliminatedIds(s.elimEliminatedIds);
        if (s.elimRound !== undefined) setElimRound(s.elimRound);
        if (s.elimWinnerId !== undefined) setElimWinnerId(s.elimWinnerId);

        // Connection status
        if (s.isConnected !== undefined) setIsConnected(s.isConnected);
        if (s.isConnecting !== undefined) setIsConnecting(s.isConnecting);
      }
    };

    // Request initial state sync on mount
    channel.postMessage({ type: "REQUEST_SYNC" });

    return () => {
      channel.close();
    };
  }, [isProjector]);

  // Admin: Listen for REQUEST_SYNC, respond with current state
  useEffect(() => {
    if (isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");
    
    channel.onmessage = (event) => {
      if (event.data && event.data.type === "REQUEST_SYNC") {
        channel.postMessage({
          type: "STATE_SYNC",
          state: {
            mode,
            roundStatus,
            winnerId,
            timers,
            targetBoxId,
            roundResult,
            boxes,
            simonSequence,
            simonCurrentStep,
            simonPhase,
            simonRound,
            hotBoxId,
            ffPhase,
            ffDisqualified,
            ffReactionMs,
            moleBoxId,
            moleScore,
            moleMisses,
            moleTimeRemaining,
            elimPressTimestamps,
            elimEliminatedIds,
            elimRound,
            elimWinnerId,
            isConnected,
            isConnecting
          }
        });
      }
    };

    return () => {
      channel.close();
    };
  }, [
    isProjector, mode, roundStatus, winnerId, timers, targetBoxId, roundResult, boxes,
    simonSequence, simonCurrentStep, simonPhase, simonRound, hotBoxId,
    ffPhase, ffDisqualified, ffReactionMs, moleBoxId, moleScore, moleMisses,
    moleTimeRemaining, elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId,
    isConnected, isConnecting
  ]);

  // Admin: Broadcast state changes to projector (excluding timers to avoid lag)
  useEffect(() => {
    if (isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");
    channel.postMessage({
      type: "STATE_SYNC",
      state: {
        mode,
        roundStatus,
        winnerId,
        timers, // Include current state of timers during events
        targetBoxId,
        roundResult,
        boxes,
        simonSequence,
        simonCurrentStep,
        simonPhase,
        simonRound,
        hotBoxId,
        ffPhase,
        ffDisqualified,
        ffReactionMs,
        moleBoxId,
        moleScore,
        moleMisses,
        moleTimeRemaining,
        elimPressTimestamps,
        elimEliminatedIds,
        elimRound,
        elimWinnerId,
        isConnected,
        isConnecting
      }
    });

    return () => {
      channel.close();
    };
  }, [
    isProjector, mode, roundStatus, winnerId, targetBoxId, roundResult, boxes,
    simonSequence, simonCurrentStep, simonPhase, simonRound, hotBoxId,
    ffPhase, ffDisqualified, ffReactionMs, moleBoxId, moleScore, moleMisses,
    moleTimeRemaining, elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId,
    isConnected, isConnecting
  ]);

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
    resetGame,
    resetSimonRound,
    unregisterDevice,

    // Simon Says
    simonSequence,
    simonCurrentStep,
    simonPhase,
    setSimonPhase,
    simonStartSteps,
    setSimonStartSteps,
    simonGrowSteps,
    setSimonGrowSteps,
    simonRound,
    startSimonRound,
    simonAdvance,

    // Hot Potato
    hotBoxId,

    // Fastest Finger
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    startFastestFinger,

    // Whack-a-Mole
    moleBoxId,
    moleScore,
    moleMisses,
    moleScoreLimit,
    setMoleScoreLimit,
    moleTimeLimit,
    setMoleTimeLimit,
    moleInterval,
    setMoleInterval,
    moleTimeRemaining,
    startWhackMole,
    nextMole,

    // Elimination
    elimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    setElimWinnerId,
    elimEvaluate,
    elimStartNextRound,
  };
}
