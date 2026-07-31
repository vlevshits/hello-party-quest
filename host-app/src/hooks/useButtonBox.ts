import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver } from "../services/serialReceiver";
import { ButtonBox, OperatingMode, BoxEventStatus } from "../modes/types";
import { NamingMode } from "../types/enums";
import { generateRandomButtonName, regenerateAllButtonNames } from "../lib/nameGenerator";
import { Language } from "./useI18n";

export function useButtonBox(language: Language = "ru") {
  const [boxes, setBoxes] = useState<ButtonBox[]>([]);
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);
  const [namingMode, setNamingModeState] = useState<NamingMode>(() => {
    const saved = localStorage.getItem("quest_hub_naming_mode");
    return saved === NamingMode.Single ? NamingMode.Single : NamingMode.Team;
  });

  const langRef = useRef(language);
  useEffect(() => {
    langRef.current = language;
  }, [language]);

  const namingModeRef = useRef(namingMode);
  useEffect(() => {
    namingModeRef.current = namingMode;
  }, [namingMode]);

  const setNamingMode = useCallback((newMode: NamingMode) => {
    setNamingModeState(newMode);
    localStorage.setItem("quest_hub_naming_mode", newMode);
  }, []);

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

  const regenerateButtonNames = useCallback((overrideMode?: NamingMode) => {
    const targetMode = overrideMode || namingModeRef.current;
    setBoxes((prev) => regenerateAllButtonNames(prev, targetMode, langRef.current));
  }, []);

  useEffect(() => {
    loadHotkeys();

    const setupListeners = async () => {
      const unlistenButton = await serialReceiver.onButtonEvent((payload) => {
        const { box_id, status } = payload;
        const time = new Date().toLocaleTimeString();

        if (status === BoxEventStatus.Unregistered) {
          setBoxes((prev) => prev.filter((b) => b.id !== box_id));
          return;
        }

        setBoxes((prev) => {
          const exists = prev.some((b) => b.id === box_id);
          if (!exists) {
            const usedNames = new Set(prev.map((b) => b.name));
            const randomName = generateRandomButtonName(
              namingModeRef.current,
              langRef.current,
              usedNames
            );
            return [
              ...prev,
              {
                id: box_id,
                name: randomName,
                color: "#007acc",
                isLocked: status === BoxEventStatus.Locked || status === BoxEventStatus.Success,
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
                    isLocked:
                      status === BoxEventStatus.Locked || status === BoxEventStatus.Success
                        ? true
                        : status === BoxEventStatus.Idle
                        ? false
                        : b.isLocked
                  }
                : b
            );
          }
        });
      });

      const unlistenRx = await serialReceiver.onSerialRx((rawLine) => {
        if (rawLine.startsWith("BOX_ID:")) {
          const colorParts = rawLine.split(":");
          if (colorParts.length === 4 && colorParts[0] === "BOX_ID" && colorParts[2] === "COLOR") {
            const boxId = parseInt(colorParts[1], 10);
            const rgb = colorParts[3].split(",");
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
                  const usedNames = new Set(prev.map((b) => b.name));
                  const randomName = generateRandomButtonName(
                    namingModeRef.current,
                    langRef.current,
                    usedNames
                  );
                  return [
                    ...prev,
                    {
                      id: boxId,
                      name: randomName,
                      color: hexColor,
                      isLocked: false,
                      lastEvent: BoxEventStatus.Idle,
                      lastEventTime: new Date().toLocaleTimeString()
                    }
                  ];
                }
                return prev;
              });
            }
          }
        }
      });

      return () => {
        unlistenButton();
        unlistenRx();
      };
    };

    const unsubscribe = setupListeners();
    return () => {
      unsubscribe.then((unsub) => unsub());
    };
  }, [loadHotkeys]);

  const handleColorChange = useCallback(async (boxId: number, hexColor: string) => {
    setBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, color: hexColor } : b))
    );
    await serialReceiver.setHexColor(boxId, hexColor);
  }, []);

  const reapplyStandbyColors = useCallback(async () => {
    for (const box of boxes) {
      if (box.color) {
        await serialReceiver.setHexColor(box.id, box.color).catch(console.error);
      }
    }
  }, [boxes]);

  const toggleLock = useCallback(async (boxId: number) => {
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
  }, []);

  const saveHotkey = useCallback(async (boxId: number, hotkey: string) => {
    try {
      await invoke("update_hotkey_map", { boxId, hotkey });
      setHotkeys((prev) => ({ ...prev, [boxId]: hotkey }));
    } catch (e: any) {
      console.error("Hotkey save failed:", e);
    }
  }, []);

  const handleModeChange = useCallback(async (newMode: OperatingMode) => {
    setMode(newMode);

    setBoxes((prev) => {
      prev.forEach((box) => {
        if (box.color) {
          serialReceiver.setHexColor(box.id, box.color).catch(console.error);
        }
      });

      return prev.map((box) => ({
        ...box,
        isLocked: false,
        lastEvent: BoxEventStatus.Idle
      }));
    });

    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const unregisterDevice = useCallback(async (boxId: number) => {
    await serialReceiver.unregisterBox(boxId);
    setBoxes((prev) => prev.filter((b) => b.id !== boxId));
  }, []);

  const turnOffAllStandbyColors = useCallback(async () => {
    setBoxes((prev) =>
      prev.map((b) => ({ ...b, color: "#000000" }))
    );
    for (const box of boxes) {
      await serialReceiver.setHexColor(box.id, "#000000").catch(console.error);
    }
  }, [boxes]);

  const applyPaletteToAllBoxes = useCallback(async (paletteColors: string[]) => {
    if (paletteColors.length === 0 || boxes.length === 0) return;

    setBoxes((prev) =>
      prev.map((box, index) => {
        const color = paletteColors[index % paletteColors.length];
        return { ...box, color };
      })
    );

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const color = paletteColors[i % paletteColors.length];
      await serialReceiver.setHexColor(box.id, color).catch(console.error);
    }
  }, [boxes]);

  const resetAllDevices = useCallback(async () => {
    await serialReceiver.resetAllDevices();
    setBoxes([]);
  }, []);

  return {
    boxes,
    setBoxes,
    hotkeys,
    handleColorChange,
    reapplyStandbyColors,
    turnOffAllStandbyColors,
    applyPaletteToAllBoxes,
    toggleLock,
    saveHotkey,
    unregisterDevice,
    resetAllDevices,
    mode,
    setMode,
    handleModeChange,
    namingMode,
    setNamingMode,
    renameBox,
    regenerateButtonNames
  };
}
