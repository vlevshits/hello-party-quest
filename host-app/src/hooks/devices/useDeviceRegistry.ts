import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { getColorForBoxIndex } from "../../data/palettes";
import { readStorage } from "../../lib/storage";
import { BoxEventStatus, ButtonBox, OperatingMode } from "../../modes/types";
import { isValidBoxId, serialReceiver } from "../../services/serialReceiver";
import { ButtonAnimationMode, StorageKey } from "../../types/enums";
import { useAsyncAction } from "../infra/useAsyncAction";
import { useButtonEvent } from "../infra/useButtonEvent";
import { useLatest } from "../infra/useLatest";
import { usePersistentState } from "../infra/usePersistentState";
import {
  createMockBoxes,
  CUSTOM_NAMES_CODEC,
  upsertBoxOnEvent,
} from "./deviceRegistryHelpers";
import { PALETTE_CODEC } from "./useStandbyLighting";

export interface DeviceRegistryOptions {
  isTestMode?: boolean;
  onPhysicalPress?: (boxId: number) => boolean;
  onDisconnected?: () => void;
  selectedPaletteId: string;
  selectedPaletteIdRef: RefObject<string>;
  selectedAnimationModeRef: RefObject<ButtonAnimationMode>;
}

export function useDeviceRegistry({
  isTestMode,
  onPhysicalPress,
  onDisconnected,
  selectedPaletteId,
  selectedPaletteIdRef,
  selectedAnimationModeRef,
}: DeviceRegistryOptions) {
  const t = useT();
  const { toast } = useToast();
  const [customNames, setCustomNames] = usePersistentState(
    StorageKey.BoxCustomNames,
    CUSTOM_NAMES_CODEC
  );
  const customNamesRef = useLatest(customNames);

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
  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);

  const boxesRef = useLatest(boxes);
  const modeRef = useLatest(mode);
  const onPhysicalPressRef = useLatest(onPhysicalPress);
  const onDisconnectedRef = useLatest(onDisconnected);

  const resetTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const sessionSyncedBoxesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (isTestMode) {
      setBoxes((prev) =>
        prev.length === 0
          ? createMockBoxes(4, selectedPaletteId, customNamesRef.current)
          : prev
      );
    }
  }, [isTestMode, selectedPaletteId, customNamesRef]);

  useButtonEvent((payload) => {
    const { box_id, status } = payload;
    const time = new Date().toLocaleTimeString();
    const now = Date.now();

    if (status === BoxEventStatus.Pressed && onPhysicalPressRef.current?.(box_id)) {
      return;
    }

    if (status === BoxEventStatus.Unregistered) {
      sessionSyncedBoxesRef.current.delete(box_id);
      setBoxes((prev) => prev.filter((b) => b.id !== box_id));
      return;
    }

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
      serialReceiver
        .configBoxHex(
          box_id,
          initialColor,
          selectedAnimationModeRef.current,
          status === BoxEventStatus.Locked
        )
        .catch((err) => console.error(`Failed to sync box ${box_id} on connect:`, err));
    }

    setBoxes((prev) =>
      upsertBoxOnEvent(
        prev,
        box_id,
        status,
        selectedPaletteIdRef.current,
        customNamesRef.current,
        isNewToSession,
        time,
        now
      )
    );
  });

  useEffect(() => {
    let disposed = false;
    let unlistenInfo: (() => void) | undefined;
    let unlistenDisconnect: (() => void) | undefined;
    const resetTimers = resetTimersRef.current;

    const setupListeners = async () => {
      const infoUnlisten = await serialReceiver.onSerialRx((rawLine: string) => {
        if (disposed) return;
        const now = Date.now();
        if (rawLine.includes(":CONNECTED")) {
          const boxId = parseInt(rawLine.split(":")[1] ?? "", 10);
          if (isValidBoxId(boxId)) {
            const currentBoxes = boxesRef.current;
            const existingIndex = currentBoxes.findIndex((b) => b.id === boxId);
            const ordinalIndex = existingIndex >= 0 ? existingIndex : currentBoxes.length;
            const existingBox = existingIndex >= 0 ? currentBoxes[existingIndex] : undefined;
            const targetColor = existingBox
              ? existingBox.color
              : getColorForBoxIndex(ordinalIndex, selectedPaletteIdRef.current);
            serialReceiver
              .configBoxHex(boxId, targetColor, selectedAnimationModeRef.current, false)
              .catch((err) => console.error(`Failed to re-sync box ${boxId} on connect:`, err));
            setBoxes((prev) =>
              prev.map((b) => (b.id === boxId ? { ...b, lastSeen: now, isOffline: false } : b))
            );
          }
        } else if (rawLine.startsWith("BOX_ID:")) {
          const boxId = parseInt(rawLine.split(":")[1] ?? "", 10);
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
        onDisconnectedRef.current?.();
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
      Object.values(resetTimers).forEach((timer) => clearTimeout(timer));
    };
  }, [boxesRef, selectedPaletteIdRef, selectedAnimationModeRef, onDisconnectedRef]);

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

  const { run: toggleLock } = useAsyncAction(
    async (boxId: number) => {
      const box = boxesRef.current.find((b) => b.id === boxId);
      if (!box) return;

      const newLock = !box.isLocked;
      if (newLock) {
        await serialReceiver.lockBox(boxId);
      } else {
        await serialReceiver.unlockBox(boxId);
      }
      setBoxes((prev) =>
        prev.map((b) => (b.id === boxId ? { ...b, isLocked: newLock } : b))
      );
    },
    {
      errorMessage: "Failed to toggle lock for box:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const { run: unregisterDevice } = useAsyncAction(
    async (boxId: number) => {
      await serialReceiver.unregisterBox(boxId);
      setCustomNames((prev) => {
        if (!(boxId in prev)) return prev;
        const next = { ...prev };
        delete next[boxId];
        return next;
      });
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
    },
    {
      errorMessage: "Failed to unregister device:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const { run: sendUnlockAll } = useAsyncAction(
    async () => {
      await serialReceiver.unlockAll();
    },
    {
      errorMessage: "Failed to unlock all boxes:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const clearAllPressedStates = useCallback(async () => {
    setBoxes((prev) =>
      prev.map((box) => ({
        ...box,
        lastEvent: BoxEventStatus.Idle,
        isLocked: false,
      }))
    );
    await sendUnlockAll();
  }, [sendUnlockAll]);

  const { run: resetAllDevices } = useAsyncAction(
    async () => {
      sessionSyncedBoxesRef.current.clear();
      await serialReceiver.resetAllDevices();
      setCustomNames({});
      setBoxes([]);
    },
    {
      errorMessage: "Failed to reset all devices:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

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
    boxesRef,
    mode,
    setMode,
    renameBox,
    toggleLock,
    unregisterDevice,
    clearAllPressedStates,
    resetAllDevices,
    toggleSimulatedDisconnect,
  };
}
