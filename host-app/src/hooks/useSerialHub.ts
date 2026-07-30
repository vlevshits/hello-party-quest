import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver } from "../services/serialReceiver";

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
      const available = await serialReceiver.listPorts();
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
      const unlistenButton = await serialReceiver.onButtonEvent((payload) => {
        const { box_id, status } = payload;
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

        // Host-side Game Mode Rules Handling on Button Event
        if (status === "PRESSED") {
          const currentM = modeRef.current;
          const currentRS = roundStatusRef.current;

          if (currentM === OperatingMode.FirstWin && currentRS === RoundStatus.Active) {
            // FirstWin: lock out other boxes immediately via batch serial command
            setRoundStatus(RoundStatus.Checking);
            setWinnerId(box_id);
            serialReceiver.lockOthers(box_id).catch(console.error);
          } else if (currentM === OperatingMode.PressAll && currentRS === RoundStatus.Active) {
            // PressAll: lock pressed box
            serialReceiver.lockBox(box_id).catch(console.error);
            const remainingUnpressed = boxesRef.current.filter(b => b.id !== box_id && !b.isLocked);
            if (remainingUnpressed.length === 0) {
              setRoundStatus(RoundStatus.AllPressed);
            }
          } else if (currentM === OperatingMode.FastestFinger) {
            if (currentRS === RoundStatus.Waiting) {
              // False start! Disqualify box
              setFfDisqualified(prev => prev.includes(box_id) ? prev : [...prev, box_id]);
              serialReceiver.lockBox(box_id).catch(console.error);
            } else if (currentRS === RoundStatus.Active) {
              // Record reaction time
              const elapsed = ffGoStartRef.current > 0 ? Date.now() - ffGoStartRef.current : null;
              if (elapsed !== null) setFfReactionMs(elapsed);
              setWinnerId(box_id);
              setRoundStatus(RoundStatus.Finished);
              setRoundResult("SUCCESS");
              serialReceiver.lockAll().catch(console.error);
            }
          } else if (currentM === OperatingMode.Elimination && currentRS === RoundStatus.Active) {
            const now = Date.now();
            setElimPressTimestamps(prev => ({ ...prev, [box_id]: now }));
            serialReceiver.lockBox(box_id).catch(console.error);
          }
        }
      });

      const unlistenRx = await serialReceiver.onSerialRx((rawLine) => {
        setLastPingTime(Date.now());
        
        const isHeartbeat = rawLine.includes("listening") || rawLine.includes("heartbeat");
        if (showRawLogsRef.current) {
          addLog(`RX: ${rawLine}`);
        } else if (!isHeartbeat && (rawLine.startsWith("SYSTEM_MSG:") || rawLine.startsWith("ERROR:"))) {
          addLog(`System: ${rawLine.replace("SYSTEM_MSG:", "")}`);
        }

        if (rawLine.startsWith("BOX_ID:")) {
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

      const unlistenDisconnect = await serialReceiver.onDisconnected(() => {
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
        await serialReceiver.disconnectPort();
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
        const res = await serialReceiver.connectPort(selectedPort);
        setIsConnected(true);
        addLog(res);
        await serialReceiver.listDevices();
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

    await serialReceiver.setHexColor(boxId, hexColor);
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

    if (targetLocked) {
      await serialReceiver.lockBox(boxId);
    } else {
      await serialReceiver.unlockBox(boxId);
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

  const handleModeChange = async (newMode: OperatingMode) => {
    setMode(newMode);
    // Reset all game mode state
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

    // Reset boxes lock state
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

    // Unlock all boxes over serial
    await serialReceiver.unlockAll();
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
    
    setRoundStatus(RoundStatus.Active);
    await serialReceiver.unlockAll();
  };

  const successRound = async () => {
    setRoundStatus(RoundStatus.Finished);
    setRoundResult("SUCCESS");
    if (winnerId !== null) {
      await serialReceiver.lockBox(winnerId);
    }
  };

  const skipRound = async () => {
    if (winnerId !== null) {
      await serialReceiver.lockBox(winnerId);
    }
    setRoundStatus(RoundStatus.Active);
    setWinnerId(null);
    for (const b of boxesRef.current) {
      if (b.id !== winnerId) {
        await serialReceiver.unlockBox(b.id);
      }
    }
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
    setRoundStatus(RoundStatus.Idle);
    for (const b of boxesRef.current) {
      await serialReceiver.unlockBox(b.id);
    }
  };

  const resetSimonRound = async () => {
    if (simonSequence.length === 0) return;
    setSimonCurrentStep(0);
    setSimonPhase("playback");
    setRoundResult(null);
    setTimers({});
    setRoundStatus(RoundStatus.Active);
    for (const b of boxesRef.current) {
      await serialReceiver.unlockBox(b.id);
    }
  };

  const resetGame = async () => {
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
    
    setSimonSequence([]);
    setSimonCurrentStep(0);
    setSimonPhase("idle");
    setSimonRound(0);
    setElimEliminatedIds([]);
    setElimRound(0);
    setElimWinnerId(null);
    setFfPhase("idle");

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
    
    for (const b of boxesRef.current) {
      await serialReceiver.unlockBox(b.id);
    }
  };

  const unregisterDevice = async (boxId: number) => {
    await serialReceiver.unregisterBox(boxId);
    setBoxes((prev) => prev.filter((b) => b.id !== boxId));
  };

  // ── Simon Says ──────────────────────────────────────────────────────────────
  const startSimonRound = async () => {
    const isSuccess = roundResult === "SUCCESS";
    const newRound = isSuccess ? simonRound + 1 : 1;
    setSimonRound(newRound);
    
    const activeBoxIds = boxes.map(b => b.id);
    if (activeBoxIds.length === 0) return;
    
    const targetLength = simonGrowSteps ? simonStartSteps + (newRound - 1) : simonStartSteps;
    let seq: number[] = [];
    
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
    setRoundStatus(RoundStatus.Active);

    for (const bId of activeBoxIds) {
      await serialReceiver.unlockBox(bId);
    }
  };

  const simonAdvance = async () => {
    if (simonCurrentStep < simonSequence.length - 1) {
      setSimonCurrentStep(prev => prev + 1);
    } else {
      setSimonPhase("player");
      setSimonCurrentStep(0);
    }
  };

  // ── Fastest Finger ──────────────────────────────────────────────────────────
  const startFastestFinger = async () => {
    setFfPhase("waiting");
    setFfDisqualified([]);
    setFfReactionMs(null);
    setRoundResult(null);
    setRoundStatus(RoundStatus.Waiting);

    for (const b of boxes) {
      await serialReceiver.setColor(b.id, 255, 0, 0); // Red = Get ready
      await serialReceiver.unlockBox(b.id);
    }

    const delay = 1500 + Math.random() * 3500;
    ffGoTimerRef.current = setTimeout(async () => {
      setFfPhase("active");
      setRoundStatus(RoundStatus.Active);
      ffGoStartRef.current = Date.now();
      for (const b of boxesRef.current) {
        if (!ffDisqualified.includes(b.id)) {
          await serialReceiver.setColor(b.id, 0, 255, 0); // Green = GO
        }
      }
    }, delay);
  };

  // ── Whack-a-Mole ────────────────────────────────────────────────────────────
  const spawnMole = async () => {
    const candidateBoxes = boxesRef.current.filter(b => !b.isLocked);
    if (candidateBoxes.length === 0) return;
    
    if (moleBoxId !== null) {
      await serialReceiver.setColor(moleBoxId, 0, 0, 0);
    }

    const nextBox = candidateBoxes[Math.floor(Math.random() * candidateBoxes.length)];
    setMoleBoxId(nextBox.id);
    await serialReceiver.setColor(nextBox.id, 255, 200, 0); // Amber

    if (molePerMoleTimerRef.current) clearTimeout(molePerMoleTimerRef.current);
    molePerMoleTimerRef.current = setTimeout(async () => {
      setMoleMisses(prev => prev + 1);
      setMoleBoxId(null);
      await serialReceiver.setColor(nextBox.id, 0, 0, 0);
      if (roundStatusRef.current === RoundStatus.Active) {
        spawnMole();
      }
    }, moleIntervalRef.current * 1000);
  };

  const startWhackMole = async () => {
    setMoleScore(0);
    setMoleMisses(0);
    setMoleBoxId(null);
    setRoundResult(null);
    setMoleTimeRemaining(moleTimeLimit);
    setRoundStatus(RoundStatus.Active);

    for (const b of boxes) {
      await serialReceiver.setColor(b.id, 0, 0, 0);
      await serialReceiver.unlockBox(b.id);
    }

    setTimeout(() => {
      spawnMole();
    }, 800);

    if (moleTimeLimit > 0) {
      if (moleTimerRef.current) clearInterval(moleTimerRef.current);
      moleTimerRef.current = setInterval(() => {
        setMoleTimeRemaining(prev => {
          if (prev <= 1) {
            clearInterval(moleTimerRef.current!);
            moleTimerRef.current = null;
            setRoundStatus(RoundStatus.Finished);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const nextMole = async () => {
    await spawnMole();
  };

  // ── Elimination ─────────────────────────────────────────────────────────────
  const elimEvaluate = async () => {
    const entries = Object.entries(elimPressTimestamps).map(([id, ts]) => ({ id: Number(id), ts }));
    if (entries.length === 0) return;
    entries.sort((a, b) => b.ts - a.ts);
    const slowestId = entries[0].id;
    setElimEliminatedIds(prev => [...prev, slowestId]);
    await serialReceiver.lockBox(slowestId);
    await serialReceiver.setColor(slowestId, 255, 0, 0);
  };

  const elimStartNextRound = async () => {
    setElimPressTimestamps({});
    setElimRound(prev => prev + 1);
    setRoundStatus(RoundStatus.Active);
    for (const b of boxes) {
      if (!elimEliminatedIds.includes(b.id)) {
        await serialReceiver.unlockBox(b.id);
        await serialReceiver.setColor(b.id, 0, 200, 0);
      }
    }
  };

  // ── Projector Synchronization Hooks ─────────────────────────────────────────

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
        
        if (s.simonSequence !== undefined) setSimonSequence(s.simonSequence);
        if (s.simonCurrentStep !== undefined) setSimonCurrentStep(s.simonCurrentStep);
        if (s.simonPhase !== undefined) setSimonPhase(s.simonPhase);
        if (s.simonRound !== undefined) setSimonRound(s.simonRound);
        
        if (s.hotBoxId !== undefined) setHotBoxId(s.hotBoxId);
        
        if (s.ffPhase !== undefined) setFfPhase(s.ffPhase);
        if (s.ffDisqualified !== undefined) setFfDisqualified(s.ffDisqualified);
        if (s.ffReactionMs !== undefined) setFfReactionMs(s.ffReactionMs);
        
        if (s.moleBoxId !== undefined) setMoleBoxId(s.moleBoxId);
        if (s.moleScore !== undefined) setMoleScore(s.moleScore);
        if (s.moleMisses !== undefined) setMoleMisses(s.moleMisses);
        if (s.moleTimeRemaining !== undefined) setMoleTimeRemaining(s.moleTimeRemaining);
        
        if (s.elimPressTimestamps !== undefined) setElimPressTimestamps(s.elimPressTimestamps);
        if (s.elimEliminatedIds !== undefined) setElimEliminatedIds(s.elimEliminatedIds);
        if (s.elimRound !== undefined) setElimRound(s.elimRound);
        if (s.elimWinnerId !== undefined) setElimWinnerId(s.elimWinnerId);

        if (s.isConnected !== undefined) setIsConnected(s.isConnected);
        if (s.isConnecting !== undefined) setIsConnecting(s.isConnecting);
      }
    };

    channel.postMessage({ type: "REQUEST_SYNC" });

    return () => {
      channel.close();
    };
  }, [isProjector]);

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

  useEffect(() => {
    if (isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");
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
