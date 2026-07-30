import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver } from "../services/serialReceiver";
import { ButtonBox, OperatingMode } from "../modes/types";

export function useButtonBox() {
  const [boxes, setBoxes] = useState<ButtonBox[]>([]);
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);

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

  useEffect(() => {
    loadHotkeys();

    const setupListeners = async () => {
      const unlistenButton = await serialReceiver.onButtonEvent((payload) => {
        const { box_id, status } = payload;
        const time = new Date().toLocaleTimeString();

        if (status === "UNREGISTERED") {
          setBoxes((prev) => prev.filter((b) => b.id !== box_id));
          return;
        }

        setBoxes((prev) => {
          const exists = prev.some((b) => b.id === box_id);
          if (!exists) {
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
                    isLocked:
                      status === "LOCKED" || status === "SUCCESS"
                        ? true
                        : status === "IDLE"
                        ? false
                        : b.isLocked
                  }
                : b
            );
          }
        });

        // Flash box card UI element
        const element = document.getElementById(`box-card-${box_id}`);
        if (element) {
          const originalBg = element.className;
          if (status === "PRESSED") {
            element.className = `${originalBg} ring-2 ring-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]`;
            setTimeout(() => {
              element.className = originalBg;
            }, 600);
          } else if (status === "LOCKED" || status === "DISQUALIFIED") {
            element.className = `${originalBg} ring-2 ring-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]`;
            setTimeout(() => {
              element.className = originalBg;
            }, 600);
          }
        }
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
                  return [
                    ...prev,
                    {
                      id: boxId,
                      name: `Button Box ${boxId}`,
                      color: hexColor,
                      isLocked: false,
                      lastEvent: "IDLE",
                      lastEventTime: new Date().toLocaleTimeString()
                    }
                  ];
                }
                return prev.map((box) => (box.id === boxId ? { ...box, color: hexColor } : box));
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

    setBoxes((prev) =>
      prev.map((box) => ({
        ...box,
        isLocked: false,
        lastEvent: "IDLE"
      }))
    );

    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const unregisterDevice = useCallback(async (boxId: number) => {
    await serialReceiver.unregisterBox(boxId);
    setBoxes((prev) => prev.filter((b) => b.id !== boxId));
  }, []);

  const resetAllDevices = useCallback(async () => {
    await serialReceiver.resetAllDevices();
    setBoxes([]);
  }, []);

  return {
    boxes,
    setBoxes,
    hotkeys,
    handleColorChange,
    toggleLock,
    saveHotkey,
    unregisterDevice,
    resetAllDevices,
    mode,
    setMode,
    handleModeChange
  };
}
