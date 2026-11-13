import { Dispatch, SetStateAction, useCallback } from "react";
import { DEFAULT_PALETTE_ID, PALETTE_OFF_ID } from "../../constants";
import { getActivePalette, normalizePaletteId } from "../../data/palettes";
import { enumCodec, readStorage, StorageCodec } from "../../lib/storage";
import { ButtonBox } from "../../modes/types";
import { serialReceiver } from "../../services/serialReceiver";
import { ButtonAnimationMode, StorageKey } from "../../types/enums";
import { useLatest } from "../infra/useLatest";
import { usePersistentState } from "../infra/usePersistentState";

export const PALETTE_CODEC: StorageCodec<string> = {
  parse: (raw) => (raw === PALETTE_OFF_ID ? PALETTE_OFF_ID : normalizePaletteId(raw)),
  serialize: (value) => value,
};

const ANIMATION_CODEC = enumCodec(
  Object.values(ButtonAnimationMode),
  ButtonAnimationMode.Breathing
);

export function useStandbyLighting() {
  const [selectedPaletteId, setSelectedPaletteId] = usePersistentState(
    StorageKey.SelectedPalette,
    PALETTE_CODEC
  );

  const [selectedAnimationMode, setSelectedAnimationMode] = usePersistentState(
    StorageKey.SelectedAnimation,
    ANIMATION_CODEC
  );

  const selectedPaletteIdRef = useLatest(selectedPaletteId);
  const selectedAnimationModeRef = useLatest(selectedAnimationMode);

  const applyBoxColor = useCallback(
    async (
      boxId: number,
      hexColor: string,
      currentBoxes: ButtonBox[],
      setBoxes: Dispatch<SetStateAction<ButtonBox[]>>
    ) => {
      try {
        const targetBox = currentBoxes.find((b) => b.id === boxId);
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
    },
    [selectedAnimationModeRef]
  );

  const applyPalette = useCallback(
    async (
      paletteId: string,
      currentBoxes: ButtonBox[],
      setBoxes: Dispatch<SetStateAction<ButtonBox[]>>
    ) => {
      const canonicalId = normalizePaletteId(paletteId);
      setSelectedPaletteId(canonicalId);

      if (canonicalId === PALETTE_OFF_ID) {
        serialReceiver
          .configAllHex("#000000", selectedAnimationModeRef.current)
          .catch(console.error);
        setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
        return;
      }

      const palette = getActivePalette(canonicalId);
      currentBoxes.forEach((box, index) => {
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
    },
    [setSelectedPaletteId, selectedAnimationModeRef]
  );

  const selectAnimationMode = useCallback(
    async (animMode: ButtonAnimationMode) => {
      setSelectedAnimationMode(animMode);
      try {
        await serialReceiver.setAnimationAll(animMode);
      } catch (e) {
        console.error("Failed to broadcast animation mode:", e);
      }
    },
    [setSelectedAnimationMode]
  );

  const turnOffStandby = useCallback(
    async (setBoxes: Dispatch<SetStateAction<ButtonBox[]>>) => {
      setSelectedPaletteId(PALETTE_OFF_ID);
      serialReceiver
        .configAllHex("#000000", selectedAnimationModeRef.current)
        .catch(console.error);
      setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
    },
    [setSelectedPaletteId, selectedAnimationModeRef]
  );

  const reapplyStandby = useCallback(
    async (
      currentBoxes: ButtonBox[],
      setBoxes: Dispatch<SetStateAction<ButtonBox[]>>
    ) => {
      const savedPalette = readStorage(StorageKey.SelectedPalette);
      if (savedPalette === PALETTE_OFF_ID) {
        await turnOffStandby(setBoxes);
        return;
      }
      const paletteId = savedPalette ? normalizePaletteId(savedPalette) : DEFAULT_PALETTE_ID;
      await applyPalette(paletteId, currentBoxes, setBoxes);
    },
    [applyPalette, turnOffStandby]
  );

  return {
    selectedPaletteId,
    selectedAnimationMode,
    selectedPaletteIdRef,
    selectedAnimationModeRef,
    applyBoxColor,
    applyPalette,
    selectAnimationMode,
    turnOffStandby,
    reapplyStandby,
  };
}
