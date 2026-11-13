import React, { createContext, useContext, useMemo, useRef } from "react";
import { SettingsLightingProvider, useSettingsState } from "@/contexts/SettingsContext";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useButtonBox } from "@/hooks/useButtonBox";
import { useI18n } from "@/hooks/useI18n";
import { ButtonBox, OperatingMode } from "@/modes/types";
import { isTauriRuntime, serialReceiver } from "@/services/serialReceiver";
import { soundEngine } from "@/services/soundEngine";
import { ButtonAnimationMode, SoundEffectType } from "@/types/enums";

export interface DevicesStateValue {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  probingBoxId: number | null;
  mode: OperatingMode;
}

export interface DevicesActionsValue {
  handleColorChange: (boxId: number, hexColor: string) => Promise<void>;
  toggleLock: (boxId: number) => Promise<void>;
  saveHotkey: (boxId: number, hotkey: string) => Promise<void>;
  renameBox: (boxId: number, newName: string) => void;
  unregisterDevice: (boxId: number) => Promise<void>;
  resetAllDevices: () => Promise<void>;
  probeBox: (boxId: number) => Promise<void>;
  unprobeBox: () => Promise<void>;
  clearAllPressedStates: () => Promise<void>;
  reapplyStandbyColors: () => Promise<void>;
  emulateClick: (boxId: number) => Promise<void>;
  setMode: (mode: OperatingMode) => void;
  handleModeChange: (newMode: OperatingMode) => Promise<void>;
  toggleSimulatedDisconnect: (boxId: number) => void;
  selectPalette: (paletteId: string) => Promise<void>;
  selectAnimationMode: (animMode: ButtonAnimationMode) => Promise<void>;
  turnOffAllStandbyColors: () => Promise<void>;
  registerPhysicalPressInterceptor: (
    handler: (boxId: number) => boolean,
    isIntercepting?: () => boolean
  ) => () => void;
}

const DevicesStateContext = createContext<DevicesStateValue | null>(null);
const DevicesActionsContext = createContext<DevicesActionsValue | null>(null);

export interface DevicesProviderProps {
  onPhysicalPress?: (boxId: number) => boolean;
  onEmulateClick?: (boxId: number, mode: OperatingMode) => Promise<void>;
  children: React.ReactNode;
}

export function DevicesProvider({
  onPhysicalPress,
  onEmulateClick,
  children,
}: DevicesProviderProps) {
  const { language } = useI18n();
  const { isTestMode } = useSettingsState();
  const physicalPressInterceptorRef = useRef<((boxId: number) => boolean) | null>(null);
  const isPhysicalPressInterceptingRef = useRef<(() => boolean) | null>(null);

  const handlePhysicalPress = useEventCallback((boxId: number) => {
    if (physicalPressInterceptorRef.current) {
      return physicalPressInterceptorRef.current(boxId);
    }
    return onPhysicalPress?.(boxId) ?? false;
  });

  const registerPhysicalPressInterceptor = useEventCallback(
    (handler: (boxId: number) => boolean, isIntercepting?: () => boolean) => {
      physicalPressInterceptorRef.current = handler;
      isPhysicalPressInterceptingRef.current = isIntercepting ?? null;
      return () => {
        if (physicalPressInterceptorRef.current === handler) {
          physicalPressInterceptorRef.current = null;
          isPhysicalPressInterceptingRef.current = null;
        }
      };
    }
  );

  const buttonBox = useButtonBox(language, handlePhysicalPress, isTestMode);

  const handleColorChange = useEventCallback(async (boxId: number, hexColor: string) => {
    await buttonBox.handleColorChange(boxId, hexColor);
  });

  const toggleLock = useEventCallback(async (boxId: number) => {
    await buttonBox.toggleLock(boxId);
  });

  const saveHotkey = useEventCallback(async (boxId: number, hotkey: string) => {
    await buttonBox.saveHotkey(boxId, hotkey);
  });

  const renameBox = useEventCallback((boxId: number, newName: string) => {
    buttonBox.renameBox(boxId, newName);
  });

  const unregisterDevice = useEventCallback(async (boxId: number) => {
    await buttonBox.unregisterDevice(boxId);
  });

  const resetAllDevices = useEventCallback(async () => {
    await buttonBox.resetAllDevices();
  });

  const probeBox = useEventCallback(async (boxId: number) => {
    await buttonBox.probeBox(boxId);
  });

  const unprobeBox = useEventCallback(async () => {
    await buttonBox.unprobeBox();
  });

  const clearAllPressedStates = useEventCallback(async () => {
    await buttonBox.clearAllPressedStates();
  });

  const reapplyStandbyColors = useEventCallback(async () => {
    await buttonBox.reapplyStandbyColors();
  });

  const emulateClick = useEventCallback(async (boxId: number) => {
    if (onEmulateClick) {
      await onEmulateClick(boxId, buttonBox.mode);
      return;
    }
    const wasIntercepting = isPhysicalPressInterceptingRef.current?.() ?? false;
    await serialReceiver.emulateButtonPress(boxId);
    if (!isTauriRuntime() && buttonBox.mode === OperatingMode.Simple && !wasIntercepting) {
      soundEngine.playSfx(SoundEffectType.Buzzer);
    }
  });

  const setMode = useEventCallback((mode: OperatingMode) => {
    buttonBox.setMode(mode);
  });

  const handleModeChange = useEventCallback(async (newMode: OperatingMode) => {
    await buttonBox.handleModeChange(newMode);
  });

  const toggleSimulatedDisconnect = useEventCallback((boxId: number) => {
    buttonBox.toggleSimulatedDisconnect(boxId);
  });

  const selectPalette = useEventCallback(async (paletteId: string) => {
    await buttonBox.selectPalette(paletteId);
  });

  const selectAnimationMode = useEventCallback(async (animMode: ButtonAnimationMode) => {
    await buttonBox.selectAnimationMode(animMode);
  });

  const turnOffAllStandbyColors = useEventCallback(async () => {
    await buttonBox.turnOffAllStandbyColors();
  });

  const stateValue = useMemo<DevicesStateValue>(
    () => ({
      boxes: buttonBox.boxes,
      hotkeys: buttonBox.hotkeys,
      probingBoxId: buttonBox.probingBoxId,
      mode: buttonBox.mode,
    }),
    [buttonBox.boxes, buttonBox.hotkeys, buttonBox.probingBoxId, buttonBox.mode]
  );

  const actionsValue = useMemo<DevicesActionsValue>(
    () => ({
      handleColorChange,
      toggleLock,
      saveHotkey,
      renameBox,
      unregisterDevice,
      resetAllDevices,
      probeBox,
      unprobeBox,
      clearAllPressedStates,
      reapplyStandbyColors,
      emulateClick,
      setMode,
      handleModeChange,
      toggleSimulatedDisconnect,
      selectPalette,
      selectAnimationMode,
      turnOffAllStandbyColors,
      registerPhysicalPressInterceptor,
    }),
    [
      handleColorChange,
      toggleLock,
      saveHotkey,
      renameBox,
      unregisterDevice,
      resetAllDevices,
      probeBox,
      unprobeBox,
      clearAllPressedStates,
      reapplyStandbyColors,
      emulateClick,
      setMode,
      handleModeChange,
      toggleSimulatedDisconnect,
      selectPalette,
      selectAnimationMode,
      turnOffAllStandbyColors,
      registerPhysicalPressInterceptor,
    ]
  );

  return (
    <DevicesStateContext.Provider value={stateValue}>
      <DevicesActionsContext.Provider value={actionsValue}>
        <SettingsLightingProvider
          selectedPaletteId={buttonBox.selectedPaletteId}
          selectedAnimationMode={buttonBox.selectedAnimationMode}
          onSelectPalette={selectPalette}
          onSelectAnimationMode={selectAnimationMode}
          onTurnOffAll={turnOffAllStandbyColors}
        >
          {children}
        </SettingsLightingProvider>
      </DevicesActionsContext.Provider>
    </DevicesStateContext.Provider>
  );
}

export function useDevicesState(): DevicesStateValue {
  const ctx = useContext(DevicesStateContext);
  if (!ctx) {
    throw new Error("useDevicesState must be used within a DevicesProvider");
  }
  return ctx;
}

export function useDevicesActions(): DevicesActionsValue {
  const ctx = useContext(DevicesActionsContext);
  if (!ctx) {
    throw new Error("useDevicesActions must be used within a DevicesProvider");
  }
  return ctx;
}

export function useBoxes(): ButtonBox[] {
  return useDevicesState().boxes;
}

export function useBox(boxId: number): ButtonBox | undefined {
  return useDevicesState().boxes.find((box) => box.id === boxId);
}

export function useBoxHotkey(boxId: number): string {
  return useDevicesState().hotkeys[boxId] ?? "";
}

export function useProbingBoxId(): number | null {
  return useDevicesState().probingBoxId;
}
