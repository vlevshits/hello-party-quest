import { DEFAULT_PALETTE_ID } from "../../constants";
import { getColorForBoxIndex } from "../../data/palettes";
import { jsonCodec } from "../../lib/storage";
import { BoxEventStatus, ButtonBox } from "../../modes/types";
import { getCurrentLanguage, getTranslation } from "../useI18n";

export const CUSTOM_NAMES_CODEC = jsonCodec<Record<number, string>>(
  {},
  (v): v is Record<number, string> => typeof v === "object" && v !== null && !Array.isArray(v)
);

export function createMockBoxes(
  count = 4,
  paletteId: string | null = DEFAULT_PALETTE_ID,
  customNames: Record<number, string> = {}
): ButtonBox[] {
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
}

export function upsertBoxOnEvent(
  prev: ButtonBox[],
  boxId: number,
  status: BoxEventStatus | string,
  paletteId: string,
  customNames: Record<number, string>,
  isNewToSession: boolean,
  time: string,
  now: number
): ButtonBox[] {
  const existingIndex = prev.findIndex((box) => box.id === boxId);
  const exists = existingIndex !== -1;
  const ordinalIndex = exists ? existingIndex : prev.length;
  const targetColor = getColorForBoxIndex(ordinalIndex, paletteId);

  if (!exists) {
    const customName = customNames[boxId];
    return [
      ...prev,
      {
        id: boxId,
        name:
          customName ||
          `${getTranslation(getCurrentLanguage(), "buttonBoxPrefix")}${prev.length + 1}`,
        hasCustomName: Boolean(customName),
        color: targetColor,
        isLocked: status === BoxEventStatus.Locked,
        lastEvent: status,
        lastEventTime: time,
        lastSeen: now,
        isOffline: false,
      },
    ];
  }

  return prev.map((box) =>
    box.id === boxId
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
}
