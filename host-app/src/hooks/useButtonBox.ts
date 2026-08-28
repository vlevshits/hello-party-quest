import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver } from "../services/serialReceiver";
import { ButtonBox, OperatingMode, BoxEventStatus } from "../modes/types";
import { Language } from "./useI18n";
import { COLOR_PALETTES } from "../data/palettes";

const getColorForBoxIndex = (index: number, paletteId: string | null): string => {
  if (!paletteId || paletteId === "off") return "#000000";
  const palette = COLOR_PALETTES.find((p) => p.id === paletteId) || COLOR_PALETTES[0];
  return palette.colors[index % palette.colors.length];
};

const createMockBoxes = (count = 4, paletteId: string | null = "neon"): ButtonBox[] => {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Button #${i + 1}`,
    color: getColorForBoxIndex(i, paletteId),
    isLocked: false,
    lastEvent: BoxEventStatus.Idle,
    lastEventTime: new Date().toLocaleTimeString(),
  }));
};

export function useButtonBox(
  language: Language = "ru",
  onPhysicalPress?: (boxId: number) => boolean,
  isTestMode?: boolean
) {
  const [boxes, setBoxes] = useState<ButtonBox[]>(() => {
    if (isTestMode) {
      const savedPalette = localStorage.getItem("quest_hub_selected_palette") || "neon";
      return createMockBoxes(4, savedPalette === "off" ? null : savedPalette);
    }
    return [];
  });
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);

  const [selectedPaletteId, setSelectedPaletteIdState] = useState<string | null>(() => {
    const saved = localStorage.getItem("quest_hub_selected_palette");
    return saved !== null ? (saved === "off" ? null : saved) : "neon";
  });

  // Sync mock boxes when test mode is toggled
  useEffect(() => {
    if (isTestMode) {
      setBoxes((prev) => {
        if (prev.length === 0) {
          return createMockBoxes(4, selectedPaletteId);
        }
        return prev;
      });
    }
  }, [isTestMode, selectedPaletteId]);

  const selectedPaletteIdRef = useRef(selectedPaletteId);
  useEffect(() => {
    selectedPaletteIdRef.current = selectedPaletteId;
  }, [selectedPaletteId]);

  const onPhysicalPressRef = useRef(onPhysicalPress);
  useEffect(() => {
    onPhysicalPressRef.current = onPhysicalPress;
  }, [onPhysicalPress]);

  const langRef = useRef(language);
  useEffect(() => {
    langRef.current = language;
  }, [language]);

  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const resetTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const loadHotkeys = useCallback(async () => {
    try {
      const mappings: Record<number, string> = await invoke("get_hotkey_map");
      if (Object.keys(mappings).length > 0) {
        setHotkeys(mappings);
      }
    } catch (e: any) {
      console.error("Failed to load hotkeys:", e);
    }
  }, []);

  const renameBox = useCallback((boxId: number, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, name: trimmed } : b))
    );
  }, []);

  useEffect(() => {
    loadHotkeys();

    // Heartbeat availability check (heartbeatTimeoutMs: 3000)
    const heartbeatInterval = setInterval(() => {
      const now = Date.now();
      setBoxes((prev) => {
        let changed = false;
        const next = prev.map((box) => {
          // If box hasn't checked in for > 3000ms and is not marked offline yet
          const lastSeenTime = box.lastSeen || 0;
          const isStale = lastSeenTime > 0 && now - lastSeenTime > 3000;
          if (isStale && !box.isOffline) {
            changed = true;
            return { ...box, isOffline: true };
          }
          return box;
        });
        return changed ? next : prev;
      });
    }, 1000);

    const setupListeners = async () => {
      const unlistenButton = await serialReceiver.onButtonEvent((payload) => {
        const { box_id, status } = payload;
        const time = new Date().toLocaleTimeString();
        const now = Date.now();

        // Check if Buzz-to-Assign intercepts this press
        if (status === BoxEventStatus.Pressed && onPhysicalPressRef.current) {
          const handled = onPhysicalPressRef.current(box_id);
          if (handled) return;
        }

        if (status === BoxEventStatus.Unregistered) {
          setBoxes((prev) => prev.filter((b) => b.id !== box_id));
          return;
        }

        // Direct Emulation (Simple mode) auto-reset after 1 second
        if (status === BoxEventStatus.Pressed && modeRef.current === OperatingMode.Simple) {
          if (resetTimersRef.current[box_id]) {
            clearTimeout(resetTimersRef.current[box_id]);
          }
          resetTimersRef.current[box_id] = setTimeout(() => {
            setBoxes((prev) =>
              prev.map((b) =>
                b.id === box_id && b.lastEvent === BoxEventStatus.Pressed
                  ? { ...b, lastEvent: BoxEventStatus.Idle }
                  : b
              )
            );
          }, 1000);
        }

        setBoxes((prev) => {
          const exists = prev.some((box) => box.id === box_id);
          if (!exists) {
            const nextOrdinal = prev.length + 1;
            const newBox: ButtonBox = {
              id: box_id,
              name: `Button #${nextOrdinal}`,
              color: getColorForBoxIndex(prev.length, selectedPaletteIdRef.current),
              isLocked: status === BoxEventStatus.Locked,
              lastEvent: status,
              lastEventTime: time,
              lastSeen: now,
              isOffline: false,
            };
            return [...prev, newBox];
          }
          return prev.map((box) =>
            box.id === box_id
              ? {
                  ...box,
                  isLocked:
                    status === BoxEventStatus.Locked
                      ? true
                      : status === BoxEventStatus.Idle
                      ? false
                      : box.isLocked,
                  lastEvent: status,
                  lastEventTime: time,
                  lastSeen: now,
                  isOffline: false,
                }
              : box
          );
        });
      });

      const unlistenInfo = await serialReceiver.onSerialRx((rawLine: string) => {
        const now = Date.now();
        if (rawLine.startsWith("STANDBY_COLOR_SAVED")) {
          const parts = rawLine.split(":");
          if (parts.length === 3) {
            const boxId = parseInt(parts[1], 10);
            const rgb = parts[2].split(",");
            if (rgb.length === 3) {
              const r = parseInt(rgb[0], 10);
              const g = parseInt(rgb[1], 10);
              const b = parseInt(rgb[2], 10);
              const hexColor =
                "#" +
                [r, g, b]
                  .map((x) => {
                    const hex = x.toString(16);
                    return hex.length === 1 ? "0" + hex : hex;
                  })
                  .join("");
              setBoxes((prev) => {
                const exists = prev.some((box) => box.id === boxId);
                if (!exists) {
                  const nextOrdinal = prev.length + 1;
                  return [
                    ...prev,
                    {
                      id: boxId,
                      name: `Button #${nextOrdinal}`,
                      color: hexColor,
                      isLocked: false,
                      lastEvent: BoxEventStatus.Idle,
                      lastEventTime: new Date().toLocaleTimeString(),
                      lastSeen: now,
                      isOffline: false,
                    }
                  ];
                }
                return prev.map((b) => (b.id === boxId ? { ...b, lastSeen: now, isOffline: false } : b));
              });
            }
          }
        } else if (rawLine.startsWith("BOX_ID:")) {
          // Parse box heartbeat or status response
          const parts = rawLine.split(":");
          const boxId = parseInt(parts[1], 10);
          if (!isNaN(boxId)) {
            setBoxes((prev) =>
              prev.map((b) => (b.id === boxId ? { ...b, lastSeen: now, isOffline: false } : b))
            );
          }
        }
      });

      const unlistenDisconnect = await serialReceiver.onDisconnected(() => {
        setBoxes([]);
      });

      return () => {
        unlistenButton();
        unlistenInfo();
        unlistenDisconnect();
      };
    };

    const cleanupPromise = setupListeners();

    return () => {
      clearInterval(heartbeatInterval);
      cleanupPromise.then((cleanup) => cleanup && cleanup());
      Object.values(resetTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, [loadHotkeys]);


  const handleColorChange = useCallback(async (boxId: number, hexColor: string) => {
    try {
      await serialReceiver.setHexColor(boxId, hexColor);
      setBoxes((prev) =>
        prev.map((box) => (box.id === boxId ? { ...box, color: hexColor } : box))
      );
    } catch (e: any) {
      console.error(`Failed to set color for box ${boxId}:`, e);
    }
  }, []);

  const selectPalette = useCallback(async (paletteId: string) => {
    setSelectedPaletteIdState(paletteId);
    localStorage.setItem("quest_hub_selected_palette", paletteId);

    const palette = COLOR_PALETTES.find((p) => p.id === paletteId);
    if (!palette) return;

    setBoxes((prev) => {
      const updated = prev.map((box, index) => {
        const color = palette.colors[index % palette.colors.length];
        serialReceiver.setHexColor(box.id, color).catch(console.error);
        return { ...box, color };
      });
      return updated;
    });
  }, []);

  const turnOffAllStandbyColors = useCallback(async () => {
    setSelectedPaletteIdState("off");
    localStorage.setItem("quest_hub_selected_palette", "off");

    setBoxes((prev) => {
      const updated = prev.map((box) => {
        serialReceiver.setHexColor(box.id, "#000000").catch(console.error);
        return { ...box, color: "#000000" };
      });
      return updated;
    });
  }, []);

  const reapplyStandbyColors = useCallback(async () => {
    const savedPalette = localStorage.getItem("quest_hub_selected_palette");
    if (savedPalette === "off") {
      await turnOffAllStandbyColors();
      return;
    }
    const paletteId = savedPalette || "neon";
    await selectPalette(paletteId);
  }, [selectPalette, turnOffAllStandbyColors]);

  const toggleLock = useCallback(
    async (boxId: number) => {
      const box = boxes.find((b) => b.id === boxId);
      if (!box) return;

      const newLock = !box.isLocked;
      try {
        if (newLock) {
          await serialReceiver.lockBox(boxId);
        } else {
          await serialReceiver.unlockBox(boxId);
        }
        setBoxes((prev) =>
          prev.map((b) => (b.id === boxId ? { ...b, isLocked: newLock } : b))
        );
      } catch (e: any) {
        console.error(`Failed to toggle lock for box ${boxId}:`, e);
      }
    },
    [boxes]
  );

  const saveHotkey = useCallback(async (boxId: number, hotkey: string) => {
    try {
      await invoke("set_hotkey", { boxId, hotkey });
      setHotkeys((prev) => ({ ...prev, [boxId]: hotkey }));
    } catch (e: any) {
      console.error("Failed to save hotkey:", e);
    }
  }, []);

  const unregisterDevice = useCallback(async (boxId: number) => {
    try {
      await serialReceiver.unregisterBox(boxId);
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
    } catch (e: any) {
      console.error(`Failed to unregister device ${boxId}:`, e);
    }
  }, []);

  const handleModeChange = useCallback(
    async (newMode: OperatingMode) => {
      setMode(newMode);
      if (newMode === OperatingMode.Simple) {
        await reapplyStandbyColors();
      }
    },
    [reapplyStandbyColors]
  );

  const clearAllPressedStates = useCallback(async () => {
    setBoxes((prev) =>
      prev.map((box) => ({
        ...box,
        lastEvent: BoxEventStatus.Idle,
        isLocked: false
      }))
    );
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetAllDevices = useCallback(async () => {
    await serialReceiver.resetAllDevices();
    setBoxes([]);
  }, []);

  const toggleSimulatedDisconnect = useCallback((boxId: number) => {
    setBoxes((prev) =>
      prev.map((b) => {
        if (b.id !== boxId) return b;
        const nextOffline = !b.isOffline;
        return {
          ...b,
          isOffline: nextOffline,
          lastSeen: nextOffline ? 0 : Date.now(),
        };
      })
    );
  }, []);

  return {
    boxes,
    setBoxes,
    hotkeys,
    handleColorChange,
    reapplyStandbyColors,
    turnOffAllStandbyColors,
    selectedPaletteId,
    selectPalette,
    applyPaletteToAllBoxes: selectPalette,
    toggleLock,
    saveHotkey,
    unregisterDevice,
    resetAllDevices,
    clearAllPressedStates,
    mode,
    setMode,
    handleModeChange,
    renameBox,
    toggleSimulatedDisconnect,
  };
}

