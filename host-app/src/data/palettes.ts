import { TranslationKey } from "../hooks/useI18n";
import { DEFAULT_PALETTE_ID, PALETTE_OFF_ID } from "../constants";

export interface ColorPalettePreset {
  id: string; // "VIBRANT_NEON", "HIGH_CONTRAST", "RETRO_ARCADE", "off"
  name: string; // Default localized name
  nameKey: TranslationKey; // i18n translation key
  colors: string[]; // Maximum contrast HEX color tokens optimized for WS2812B through diffuser plastic
}

export interface AppearanceSettings {
  activePaletteId: string; // Selected global color palette
  customPaletteColors?: string[]; // Custom colors if CUSTOM selected
}

export const COLOR_PALETTE_PRESETS: [ColorPalettePreset, ...ColorPalettePreset[]] = [
  {
    id: DEFAULT_PALETTE_ID,
    name: "RGB Неон",
    nameKey: "paletteNeon",
    // Alternating warm/cold opposite wavelengths for maximum distinction through diffuser plastic
    colors: [
      "#ff0000", // 1. Pure Red
      "#00f5ff", // 2. Electric Cyan (high contrast against Red)
      "#ffe600", // 3. Pure Yellow (high contrast against Cyan)
      "#0044ff", // 4. Royal Blue (high contrast against Yellow)
      "#00ff22", // 5. Pure Green (high contrast against Blue)
      "#ff0099", // 6. Hot Magenta (high contrast against Green)
      "#ff6a00", // 7. Blaze Orange (high contrast against Magenta)
      "#9d00ff", // 8. Ultraviolet (high contrast against Orange)
    ],
  },
  {
    id: "HIGH_CONTRAST",
    name: "Высокий контраст",
    nameKey: "paletteHighContrast",
    // Bold, primary-dominant stadium tokens with maximal optical separation
    colors: [
      "#e60000", // 1. Crimson Red
      "#0070ff", // 2. Electric Cobalt
      "#39ff14", // 3. Neon Lime Green
      "#8000ff", // 4. Deep Violet
      "#ffaa00", // 5. Warm Amber Gold
      "#00e5cc", // 6. Aqua Turquoise
      "#ff1493", // 7. Deep Rose Pink
      "#ffffff", // 8. Pure White / Ice Glow
    ],
  },
  {
    id: "RETRO_ARCADE",
    name: "Ретро Аркада",
    nameKey: "paletteRetroArcade",
    // Saturated 80s arcade neon spectrum alternating across the color wheel
    colors: [
      "#ff0055", // 1. Laser Pink
      "#00ff66", // 2. Pixel Green
      "#ffff00", // 3. Solar Yellow
      "#1020ff", // 4. Deep Synthwave Blue
      "#ff5500", // 5. Arcade Orange
      "#00e5ff", // 6. Cyber Cyan
      "#aa00ff", // 7. Hyper Violet
      "#80ff00", // 8. Acid Lime
    ],
  },
  {
    id: "MONO_WHITE",
    name: "Моно Белый",
    nameKey: "paletteMonoWhite",
    colors: ["#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff"],
  },
  {
    id: "MONO_BLUE",
    name: "Моно Синий",
    nameKey: "paletteMonoBlue",
    colors: ["#0055ff", "#0055ff", "#0055ff", "#0055ff", "#0055ff", "#0055ff", "#0055ff", "#0055ff"],
  },
  {
    id: "MONO_CYAN",
    name: "Моно Циан",
    nameKey: "paletteMonoCyan",
    colors: ["#00e5ff", "#00e5ff", "#00e5ff", "#00e5ff", "#00e5ff", "#00e5ff", "#00e5ff", "#00e5ff"],
  },
  {
    id: "MONO_YELLOW",
    name: "Моно Желтый",
    nameKey: "paletteMonoYellow",
    colors: ["#ffe600", "#ffe600", "#ffe600", "#ffe600", "#ffe600", "#ffe600", "#ffe600", "#ffe600"],
  },
  {
    id: "MONO_PURPLE",
    name: "Моно Фиолетовый",
    nameKey: "paletteMonoPurple",
    colors: ["#9d00ff", "#9d00ff", "#9d00ff", "#9d00ff", "#9d00ff", "#9d00ff", "#9d00ff", "#9d00ff"],
  },
  {
    id: "MONO_ORANGE",
    name: "Моно Оранжевый",
    nameKey: "paletteMonoOrange",
    colors: ["#ff6a00", "#ff6a00", "#ff6a00", "#ff6a00", "#ff6a00", "#ff6a00", "#ff6a00", "#ff6a00"],
  },
  {
    id: PALETTE_OFF_ID,
    name: "Выключить подсветку",
    nameKey: "turnOffLeds",
    colors: [
      "#18181b", "#18181b", "#18181b", "#18181b",
      "#18181b", "#18181b", "#18181b", "#18181b",
    ],
  },
];

// Backwards compatibility alias
export type ColorPalette = ColorPalettePreset;
export const COLOR_PALETTES = COLOR_PALETTE_PRESETS;

/**
 * Normalizes legacy palette IDs to the distinct canonical preset IDs or 'off'.
 */
export function normalizePaletteId(id: string | null | undefined): string {
  if (id === PALETTE_OFF_ID) return PALETTE_OFF_ID;
  if (!id) return DEFAULT_PALETTE_ID;
  const lower = id.toLowerCase();
  if (lower === "neon" || lower === "vibrant_neon" || lower === "aurora" || lower === "aurora_night") {
    return DEFAULT_PALETTE_ID;
  }
  if (lower === "contrast" || lower === "high_contrast") {
    return "HIGH_CONTRAST";
  }
  if (lower === "retro" || lower === "retro_arcade" || lower === "pastel" || lower === "pastel_party" || lower === "sunset" || lower === "sunset_glow") {
    return "RETRO_ARCADE";
  }
  if (lower === "mono_white" || lower === "white") return "MONO_WHITE";
  if (lower === "mono_blue" || lower === "blue") return "MONO_BLUE";
  if (lower === "mono_cyan" || lower === "cyan") return "MONO_CYAN";
  if (lower === "mono_yellow" || lower === "yellow") return "MONO_YELLOW";
  if (lower === "mono_purple" || lower === "purple") return "MONO_PURPLE";
  if (lower === "mono_orange" || lower === "orange") return "MONO_ORANGE";

  const found = COLOR_PALETTE_PRESETS.find((p) => p.id === id);
  return found ? found.id : "VIBRANT_NEON";
}

/**
 * Resolves the preset object for a given palette ID.
 */
export function getActivePalette(id: string | null | undefined): ColorPalettePreset {
  const normId = normalizePaletteId(id);
  if (normId === "off") {
    return COLOR_PALETTE_PRESETS.find((p) => p.id === "off")!;
  }
  return (
    COLOR_PALETTE_PRESETS.find((p) => p.id === normId) ||
    COLOR_PALETTE_PRESETS[0]
  );
}

/**
 * Returns array of active palette colors. If custom colors provided, uses them.
 */
export function getActivePaletteColors(
  id: string | null | undefined,
  customColors?: string[]
): string[] {
  if (customColors && customColors.length > 0) return customColors;
  const palette = getActivePalette(id);
  return palette.colors;
}

/**
 * Returns color at a given index from the active palette.
 */
export function getColorForBoxIndex(
  index: number,
  paletteId: string | null | undefined,
  customColors?: string[]
): string {
  if (paletteId === "off") return "#000000";
  const colors = getActivePaletteColors(paletteId, customColors);
  return colors[index % colors.length] ?? "#000000";
}
