export interface ColorPalette {
  id: string;
  nameKey: string;
  colors: string[];
}

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: "neon",
    nameKey: "paletteNeon",
    colors: ["#ef4444", "#10b981", "#ec4899", "#eab308", "#3b82f6", "#a855f7"]
  },
  {
    id: "sunset",
    nameKey: "paletteSunset",
    colors: ["#ff4500", "#06b6d4", "#eab308", "#8b5cf6", "#f43f5e", "#10b981"]
  },
  {
    id: "aurora",
    nameKey: "paletteAurora",
    colors: ["#3b82f6", "#f97316", "#10b981", "#d946ef", "#eab308", "#6366f1"]
  },
  {
    id: "off",
    nameKey: "turnOffLeds",
    colors: ["#18181b", "#18181b", "#18181b", "#18181b", "#18181b", "#18181b"]
  }
];
