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

const HEX_6_RE = /^#[0-9a-f]{6}$/;
const HEX_3_RE = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/;
const MIN_DISTINCT_RGB_DISTANCE = 110;

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

function parseNormalizedRgb(hex: string): RgbTuple {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function rgbDistance(hexA: string, hexB: string): number {
  const a = parseNormalizedRgb(hexA);
  const b = parseNormalizedRgb(hexB);
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function minRgbDistance(candidate: string, usedList: readonly string[]): number {
  let min = Infinity;
  for (const used of usedList) {
    const dist = rgbDistance(candidate, used);
    if (dist < min) {
      min = dist;
    }
  }
  return min;
}

function dedupeValidHexColors(colors: Iterable<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of colors) {
    const normalized = normalizeHexColor(raw, "");
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

/**
 * Normalizes a hex color string to lowercase `#rrggbb`.
 * Expands `#rgb` shorthand; returns `fallback` for invalid inputs.
 */
export function normalizeHexColor(
  hex: string | null | undefined,
  fallback = "#38bdf8"
): string {
  if (typeof hex !== "string") return fallback;
  const trimmed = hex.trim().toLowerCase();
  if (HEX_6_RE.test(trimmed)) return trimmed;
  if (HEX_3_RE.test(trimmed)) {
    return trimmed.replace(HEX_3_RE, "#$1$1$2$2$3$3");
  }
  return fallback;
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Returns true if the WCAG 2.2 relative luminance of the hex color favors dark foreground text.
 */
export function isLightHexColor(hex: string): boolean {
  const norm = normalizeHexColor(hex, "#000000");
  const { r, g, b } = parseNormalizedRgb(norm);
  const luminance =
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b);
  return luminance > 0.1791;
}

/**
 * Returns normalized, deduplicated distinct colors for team selection and multi-color games.
 * Falls back to `COLOR_PALETTE_PRESETS[0].colors` (`VIBRANT_NEON`) for `off` or monochrome presets.
 */
export function getDistinctPaletteColors(
  id: string | null | undefined,
  customColors?: string[]
): string[] {
  if (customColors) {
    const distinctCustom = dedupeValidHexColors(customColors);
    if (distinctCustom.length >= 2) {
      return distinctCustom;
    }
  }
  const palette = getActivePalette(id);
  if (palette.id !== PALETTE_OFF_ID) {
    const distinctPalette = dedupeValidHexColors(palette.colors);
    if (distinctPalette.length >= 2) {
      return distinctPalette;
    }
  }
  return dedupeValidHexColors(COLOR_PALETTE_PRESETS[0].colors);
}

/**
 * Picks the next palette color that is unused and perceptually distinct from `usedColors`.
 * Falls back gracefully when the palette is saturated while avoiding `excludeColor`.
 */
export function pickNextUnusedTeamColor(
  paletteColors: string[],
  usedColors: Iterable<string>,
  excludeColor?: string
): string {
  const dedupedPalette = dedupeValidHexColors(paletteColors);
  const palette =
    dedupedPalette.length >= 2
      ? dedupedPalette
      : dedupeValidHexColors(COLOR_PALETTE_PRESETS[0].colors);

  const usedSet = new Set<string>();
  const usedList: string[] = [];
  for (const raw of usedColors) {
    const norm = normalizeHexColor(raw, "");
    if (!norm) continue;
    usedList.push(norm);
    usedSet.add(norm);
  }

  const excludeNorm = excludeColor ? normalizeHexColor(excludeColor, "") : "";
  if (excludeNorm) {
    usedList.push(excludeNorm);
    usedSet.add(excludeNorm);
  }

  const firstPaletteColor = palette[0] ?? "#ff0000";
  if (usedList.length === 0) {
    return firstPaletteColor;
  }

  // Pass 1: unused color with perceptual distance >= MIN_DISTINCT_RGB_DISTANCE
  for (const candidate of palette) {
    if (!usedSet.has(candidate) && minRgbDistance(candidate, usedList) >= MIN_DISTINCT_RGB_DISTANCE) {
      return candidate;
    }
  }

  // Pass 2: saturated fallback — avoid excludeColor, prefer unused, maximize min RGB distance
  const nonExcluded = excludeNorm
    ? palette.filter((candidate) => candidate !== excludeNorm)
    : palette;
  const unusedNonExcluded = nonExcluded.filter((candidate) => !usedSet.has(candidate));
  const candidates =
    unusedNonExcluded.length > 0
      ? unusedNonExcluded
      : nonExcluded.length > 0
        ? nonExcluded
        : palette;

  let bestCandidate = candidates[0] ?? firstPaletteColor;
  let bestDistance = -1;
  for (const candidate of candidates) {
    const dist = minRgbDistance(candidate, usedList);
    if (dist > bestDistance) {
      bestDistance = dist;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}
