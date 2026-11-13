import { useCallback } from "react";
import { OperatingMode } from "../modes/types";
import { LanguageCode } from "../types/enums";
import { useDeviceRegistry } from "./devices/useDeviceRegistry";
import { useHotkeys } from "./devices/useHotkeys";
import { useProbe } from "./devices/useProbe";
import { useStandbyLighting } from "./devices/useStandbyLighting";
import { Language } from "./useI18n";

export function useButtonBox(
  _language: Language = LanguageCode.Ru,
  onPhysicalPress?: (boxId: number) => boolean,
  isTestMode?: boolean
) {
  const { hotkeys, saveHotkey } = useHotkeys();
  const { probingBoxId, probeBox, unprobeBox, resetProbeState } = useProbe();
  const {
    selectedPaletteId,
    selectedAnimationMode,
    selectedPaletteIdRef,
    selectedAnimationModeRef,
    applyBoxColor,
    applyPalette,
    selectAnimationMode,
    turnOffStandby,
    reapplyStandby,
  } = useStandbyLighting();

  const {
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
  } = useDeviceRegistry({
    isTestMode,
    onPhysicalPress,
    onDisconnected: resetProbeState,
    selectedPaletteId,
    selectedPaletteIdRef,
    selectedAnimationModeRef,
  });

  const handleColorChange = useCallback(
    (boxId: number, hexColor: string) =>
      applyBoxColor(boxId, hexColor, boxesRef.current, setBoxes),
    [applyBoxColor, boxesRef, setBoxes]
  );

  const selectPalette = useCallback(
    (paletteId: string) => applyPalette(paletteId, boxesRef.current, setBoxes),
    [applyPalette, boxesRef, setBoxes]
  );

  const turnOffAllStandbyColors = useCallback(
    () => turnOffStandby(setBoxes),
    [turnOffStandby, setBoxes]
  );

  const reapplyStandbyColors = useCallback(
    () => reapplyStandby(boxesRef.current, setBoxes),
    [reapplyStandby, boxesRef, setBoxes]
  );

  const handleModeChange = useCallback(
    async (newMode: OperatingMode) => {
      setMode(newMode);
      if (newMode === OperatingMode.Simple) {
        await reapplyStandbyColors();
      }
    },
    [setMode, reapplyStandbyColors]
  );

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
