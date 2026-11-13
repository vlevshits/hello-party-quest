import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { serialReceiver, isValidBoxId, isTauriRuntime } from "../services/serialReceiver";
import { ButtonBox, OperatingMode, BoxEventStatus } from "../modes/types";
import { ButtonAnimationMode, LanguageCode, StorageKey } from "../types/enums";
import { DEFAULT_PALETTE_ID, PALETTE_OFF_ID } from "../constants";
import { StorageCodec, enumCodec, jsonCodec, readStorage } from "../lib/storage";
import { usePersistentState } from "./infra/usePersistentState";
import { useLatest } from "./infra/useLatest";
import { useButtonEvent } from "./infra/useButtonEvent";
import { Language, getCurrentLanguage, getTranslation } from "./useI18n";
import {
  normalizePaletteId,
  getActivePalette,
  getColorForBoxIndex,
} from "../data/palettes";

const createMockBoxes = (
  count = 4,
  paletteId: string | null = DEFAULT_PALETTE_ID,
  customNames: Record<number, string> = {}
): ButtonBox[] => {
  const prefix = getTranslation(getCurrentLanguage(), "buttonBoxPrefix");
  return Array.from({ length: count }, (_, i) => {
    const id = i + 1;
    const customName = customNames[id];
    return {
      id,
      name: customName || `${prefix}${id}`,
      hasCustomName: Boolean(customName),
      color: getColorForBoxIndex(i, paletteId),
      isLocked: false,
      lastEvent: BoxEventStatus.Idle,
      lastEventTime: new Date().toLocaleTimeString(),
      isOffline: false,
    };
  });
};

const CUSTOM_NAMES_CODEC = jsonCodec<Record<number, string>>(
  {},
  (v): v is Record<number, string> => typeof v === "object" && v !== null && !Array.isArray(v)
);

const PALETTE_CODEC: StorageCodec<string> = {
  parse: (raw) => (raw === PALETTE_OFF_ID ? PALETTE_OFF_ID : normalizePaletteId(raw)),
  serialize: (value) => value,
};

const ANIMATION_CODEC = enumCodec(
  Object.values(ButtonAnimationMode),
  ButtonAnimationMode.Breathing
);

export function useButtonBox(
  _language: Language = LanguageCode.Ru,
  onPhysicalPress?: (boxId: number) => boolean,
  isTestMode?: boolean
) {
  const [selectedPaletteId, setSelectedPaletteId] = usePersistentState(
    StorageKey.SelectedPalette,
    PALETTE_CODEC
  );

  const [selectedAnimationMode, setSelectedAnimationMode] = usePersistentState(
    StorageKey.SelectedAnimation,
    ANIMATION_CODEC
  );

  const [customNames, setCustomNames] = usePersistentState(
    StorageKey.BoxCustomNames,
    CUSTOM_NAMES_CODEC
  );
  const customNamesRef = useLatest(customNames);

  const [probingBoxId, setProbingBoxId] = useState<number | null>(null);
  const probeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [boxes, setBoxes] = useState<ButtonBox[]>(() => {
    if (isTestMode) {
      return createMockBoxes(
        4,
        PALETTE_CODEC.parse(readStorage(StorageKey.SelectedPalette)),
        CUSTOM_NAMES_CODEC.parse(readStorage(StorageKey.BoxCustomNames))
      );
    }
    return [];
  });
  const [hotkeys, setHotkeys] = useState<Record<number, string>>({
    1: "1",
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
  });
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);

  // Sync mock boxes when test mode is toggled
  useEffect(() => {
    if (isTestMode) {
      setBoxes((prev) => {
        if (prev.length === 0) {
          return createMockBoxes(4, selectedPaletteId, customNamesRef.current);
        }
        return prev;
      });
    }
  }, [isTestMode, selectedPaletteId, customNamesRef]);

  const selectedPaletteIdRef = useLatest(selectedPaletteId);
  const selectedAnimationModeRef = useLatest(selectedAnimationMode);
  const onPhysicalPressRef = useLatest(onPhysicalPress);
  const modeRef = useLatest(mode);
  const boxesRef = useLatest(boxes);

  const isMasterPausedRef = useRef(false);

  const resetTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const sessionSyncedBoxesRef = useRef<Set<number>>(new Set());

  const loadHotkeys = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const mappings: Record<number, string> = await invoke("get_hotkey_map");
      if (mappings && typeof mappings === "object") {
        setHotkeys(mappings);
      }
    } catch (e: unknown) {
      console.error("Failed to load hotkeys:", e);
    }
  }, []);

  const renameBox = useCallback(
    (boxId: number, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      setCustomNames((prev) => ({ ...prev, [boxId]: trimmed }));
      setBoxes((prev) =>
        prev.map((b) =>
          b.id === boxId ? { ...b, name: trimmed, hasCustomName: true } : b
        )
      );
    },
    [setCustomNames]
  );

  useButtonEvent((payload) => {
    const { box_id, status } = payload;
    const time = new Date().toLocaleTimeString();
    const now = Date.now();

    // Check if Buzz-to-Assign intercepts this press
    if (status === BoxEventStatus.Pressed && onPhysicalPressRef.current) {
      const handled = onPhysicalPressRef.current(box_id);
      if (handled) return;
    }

    if (status === BoxEventStatus.Unregistered) {
      sessionSyncedBoxesRef.current.delete(box_id);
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

    const isNewToSession = !sessionSyncedBoxesRef.current.has(box_id);
    if (isNewToSession) {
      sessionSyncedBoxesRef.current.add(box_id);
      const currentBoxes = boxesRef.current;
      const existingIndex = currentBoxes.findIndex((box) => box.id === box_id);
      const ordinalIndex = existingIndex !== -1 ? existingIndex : currentBoxes.length;
      const initialColor = getColorForBoxIndex(ordinalIndex, selectedPaletteIdRef.current);
      const initialAnim = selectedAnimationModeRef.current;
      serialReceiver
        .configBoxHex(box_id, initialColor, initialAnim, status === BoxEventStatus.Locked)
        .catch((err) => console.error(`Failed to sync box ${box_id} on connect:`, err));
    }

    setBoxes((prev) => {
      const existingIndex = prev.findIndex((box) => box.id === box_id);
      const exists = existingIndex !== -1;
      const ordinalIndex = exists ? existingIndex : prev.length;
      const targetColor = getColorForBoxIndex(ordinalIndex, selectedPaletteIdRef.current);

      if (!exists) {
        const nextOrdinal = prev.length + 1;
        const customName = customNamesRef.current[box_id];
        const newBox: ButtonBox = {
          id: box_id,
          name: customName || `${getTranslation(getCurrentLanguage(), "buttonBoxPrefix")}${nextOrdinal}`,
          hasCustomName: Boolean(customName),
          color: targetColor,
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
            color: isNewToSession ? targetColor : box.color,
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

  useEffect(() => {
    loadHotkeys();

    let disposed = false;
    let unlistenInfo: (() => void) | undefined;
    let unlistenDisconnect: (() => void) | undefined;

    const setupListeners = async () => {
      const infoUnlisten = await serialReceiver.onSerialRx((rawLine: string) => {
        if (disposed) return;
        const now = Date.now();
        if (rawLine.includes(":CONNECTED")) {
          const parts = rawLine.split(":");
          const boxId = parseInt(parts[1], 10);
          if (isValidBoxId(boxId)) {
            const currentBoxes = boxesRef.current;
            const existingIndex = currentBoxes.findIndex((b) => b.id === boxId);
            const ordinalIndex = existingIndex >= 0 ? existingIndex : currentBoxes.length;
            const targetColor =
              existingIndex >= 0
                ? currentBoxes[existingIndex].color
                : getColorForBoxIndex(ordinalIndex, selectedPaletteIdRef.current);
            const targetAnim = selectedAnimationModeRef.current;
            serialReceiver
              .configBoxHex(boxId, targetColor, targetAnim, false)
              .catch((err) => console.error(`Failed to re-sync box ${boxId} on connect:`, err));
            setBoxes((prev) =>
              prev.map((b) => (b.id === boxId ? { ...b, lastSeen: now, isOffline: false } : b))
            );
          }
        } else if (rawLine.startsWith("BOX_ID:")) {
          // Parse box heartbeat or status response
          const parts = rawLine.split(":");
          const boxId = parseInt(parts[1], 10);
          if (isValidBoxId(boxId)) {
            setBoxes((prev) =>
              prev.map((b) => (b.id === boxId ? { ...b, lastSeen: now, isOffline: false } : b))
            );
          }
        }
      });

      if (disposed) {
        infoUnlisten();
      } else {
        unlistenInfo = infoUnlisten;
      }

      const disconnectUnlisten = await serialReceiver.onDisconnected(() => {
        if (disposed) return;
        sessionSyncedBoxesRef.current.clear();
        isMasterPausedRef.current = false;
        setProbingBoxId(null);
        setBoxes([]);
      });

      if (disposed) {
        disconnectUnlisten();
      } else {
        unlistenDisconnect = disconnectUnlisten;
      }
    };

    setupListeners();

    return () => {
      disposed = true;
      unlistenInfo?.();
      unlistenDisconnect?.();
      Object.values(resetTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, [loadHotkeys, boxesRef, selectedPaletteIdRef, selectedAnimationModeRef]);

  const handleColorChange = useCallback(async (boxId: number, hexColor: string) => {
    try {
      const targetBox = boxesRef.current.find((b) => b.id === boxId);
      await serialReceiver.configBoxHex(
        boxId,
        hexColor,
        selectedAnimationModeRef.current,
        targetBox?.isLocked
      );
      setBoxes((prev) =>
        prev.map((box) => (box.id === boxId ? { ...box, color: hexColor } : box))
      );
    } catch (e: unknown) {
      console.error(`Failed to set color for box ${boxId}:`, e);
    }
  }, []);

  const selectPalette = useCallback(async (paletteId: string) => {
    const canonicalId = normalizePaletteId(paletteId);
    setSelectedPaletteId(canonicalId);

    if (canonicalId === PALETTE_OFF_ID) {
      serialReceiver.configAllHex("#000000", selectedAnimationModeRef.current).catch(console.error);
      setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
      return;
    }

    const palette = getActivePalette(canonicalId);
    boxesRef.current.forEach((box, index) => {
      const color = palette.colors[index % palette.colors.length];
      serialReceiver
        .configBoxHex(box.id, color, selectedAnimationModeRef.current, box.isLocked)
        .catch(console.error);
    });
    setBoxes((prev) =>
      prev.map((box, index) => ({
        ...box,
        color: palette.colors[index % palette.colors.length],
      }))
    );
  }, [setSelectedPaletteId]);

  const selectAnimationMode = useCallback(async (animMode: ButtonAnimationMode) => {
    setSelectedAnimationMode(animMode);
    try {
      await serialReceiver.setAnimationAll(animMode);
    } catch (e) {
      console.error("Failed to broadcast animation mode:", e);
    }
  }, [setSelectedAnimationMode]);

  const unprobeBox = useCallback(async () => {
    if (probeTimeoutRef.current) {
      clearTimeout(probeTimeoutRef.current);
      probeTimeoutRef.current = null;
    }
    setProbingBoxId(null);
    try {
      await serialReceiver.unprobe();
    } catch (e) {
      console.error("Failed to send unprobe command:", e);
    }
  }, []);

  const probeBox = useCallback(async (boxId: number) => {
    if (probeTimeoutRef.current) {
      clearTimeout(probeTimeoutRef.current);
      probeTimeoutRef.current = null;
    }
    if (probingBoxId === boxId) {
      await unprobeBox();
      return;
    }
    setProbingBoxId(boxId);
    try {
      await serialReceiver.probeBox(boxId);
    } catch (e) {
      console.error(`Failed to probe box ${boxId}:`, e);
    }
    // Auto restore after 6 seconds
    probeTimeoutRef.current = setTimeout(() => {
      unprobeBox();
    }, 6000);
  }, [probingBoxId, unprobeBox]);

  const turnOffAllStandbyColors = useCallback(async () => {
    setSelectedPaletteId(PALETTE_OFF_ID);

    serialReceiver.configAllHex("#000000", selectedAnimationModeRef.current).catch(console.error);
    setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
  }, [setSelectedPaletteId]);

  const reapplyStandbyColors = useCallback(async () => {
    const savedPalette = readStorage(StorageKey.SelectedPalette);
    if (savedPalette === PALETTE_OFF_ID) {
      await turnOffAllStandbyColors();
      return;
    }
    const paletteId = savedPalette ? normalizePaletteId(savedPalette) : DEFAULT_PALETTE_ID;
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
      } catch (e: unknown) {
        console.error(`Failed to toggle lock for box ${boxId}:`, e);
      }
    },
    [boxes]
  );

  const saveHotkey = useCallback(async (boxId: number, hotkey: string) => {
    try {
      if (isTauriRuntime()) {
        await invoke("set_hotkey", { boxId, hotkey });
      }
      setHotkeys((prev) => ({ ...prev, [boxId]: hotkey }));
    } catch (e: unknown) {
      console.error("Failed to save hotkey:", e);
    }
  }, []);

  const unregisterDevice = useCallback(async (boxId: number) => {
    try {
      await serialReceiver.unregisterBox(boxId);
      setCustomNames((prev) => {
        if (!(boxId in prev)) return prev;
        const next = { ...prev };
        delete next[boxId];
        return next;
      });
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
    } catch (e: unknown) {
      console.error(`Failed to unregister device ${boxId}:`, e);
    }
  }, [setCustomNames]);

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
        isLocked: false,
      }))
    );
    await serialReceiver.unlockAll().catch(console.error);
  }, []);

  const resetAllDevices = useCallback(async () => {
    sessionSyncedBoxesRef.current.clear();
    await serialReceiver.resetAllDevices();
    setCustomNames({});
    setBoxes([]);
  }, [setCustomNames]);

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
    selectedAnimationMode,
    selectAnimationMode,
    probingBoxId,
    probeBox,
    unprobeBox,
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
