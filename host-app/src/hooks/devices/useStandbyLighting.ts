import { Dispatch, SetStateAction, useCallback } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { DEFAULT_PALETTE_ID, PALETTE_OFF_ID } from "../../constants";
import { getActivePalette, normalizePaletteId } from "../../data/palettes";
import { enumCodec, readStorage, StorageCodec } from "../../lib/storage";
import { ButtonBox } from "../../modes/types";
import { serialReceiver } from "../../services/serialReceiver";
import { ButtonAnimationMode, StorageKey } from "../../types/enums";
import { useAsyncAction } from "../infra/useAsyncAction";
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
  const t = useT();
  const { toast } = useToast();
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

  const { run: runHardwareLighting } = useAsyncAction(
    async (fn: () => Promise<unknown>) => {
      await fn();
    },
    {
      errorMessage: "Failed to apply standby lighting:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const applyBoxColor = useCallback(
    async (
      boxId: number,
      hexColor: string,
      currentBoxes: ButtonBox[],
      setBoxes: Dispatch<SetStateAction<ButtonBox[]>>
    ) => {
      const targetBox = currentBoxes.find((b) => b.id === boxId);
      await runHardwareLighting(async () => {
        await serialReceiver.configBoxHex(
          boxId,
          hexColor,
          selectedAnimationModeRef.current,
          targetBox?.isLocked
        );
        setBoxes((prev) =>
          prev.map((box) => (box.id === boxId ? { ...box, color: hexColor } : box))
        );
      });
    },
    [selectedAnimationModeRef, runHardwareLighting]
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
        runHardwareLighting(() =>
          serialReceiver.configAllHex("#000000", selectedAnimationModeRef.current)
        );
        setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
        return;
      }

      const palette = getActivePalette(canonicalId);
      currentBoxes.forEach((box, index) => {
        const color = palette.colors[index % palette.colors.length] ?? "#000000";
        runHardwareLighting(() =>
          serialReceiver.configBoxHex(box.id, color, selectedAnimationModeRef.current, box.isLocked)
        );
      });
      setBoxes((prev) =>
        prev.map((box, index) => ({
          ...box,
          color: palette.colors[index % palette.colors.length] ?? "#000000",
        }))
      );
    },
    [setSelectedPaletteId, selectedAnimationModeRef, runHardwareLighting]
  );

  const selectAnimationMode = useCallback(
    async (animMode: ButtonAnimationMode) => {
      setSelectedAnimationMode(animMode);
      await runHardwareLighting(() => serialReceiver.setAnimationAll(animMode));
    },
    [setSelectedAnimationMode, runHardwareLighting]
  );

  const turnOffStandby = useCallback(
    async (setBoxes: Dispatch<SetStateAction<ButtonBox[]>>) => {
      setSelectedPaletteId(PALETTE_OFF_ID);
      runHardwareLighting(() =>
        serialReceiver.configAllHex("#000000", selectedAnimationModeRef.current)
      );
      setBoxes((prev) => prev.map((box) => ({ ...box, color: "#000000" })));
    },
    [setSelectedPaletteId, selectedAnimationModeRef, runHardwareLighting]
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
