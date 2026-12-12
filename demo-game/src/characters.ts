import { RgbColor } from "./protocol";

export interface CartoonCharacter {
  boxId: number;
  name: string;
  emoji: string;
  hex: string;
  softBg: string;
  rgb: RgbColor;
}

const ROSTER: CartoonCharacter[] = [
  {
    boxId: 1,
    name: "Ribbit",
    emoji: "🐸",
    hex: "#22C55E",
    softBg: "#DCFCE7",
    rgb: { r: 34, g: 197, b: 94 },
  },
  {
    boxId: 2,
    name: "Quackers",
    emoji: "🦆",
    hex: "#FACC15",
    softBg: "#FEF9C3",
    rgb: { r: 250, g: 204, b: 21 },
  },
  {
    boxId: 3,
    name: "Mochi",
    emoji: "🐱",
    hex: "#EC4899",
    softBg: "#FCE7F3",
    rgb: { r: 236, g: 72, b: 153 },
  },
  {
    boxId: 4,
    name: "Chomp",
    emoji: "🦖",
    hex: "#38BDF8",
    softBg: "#E0F2FE",
    rgb: { r: 56, g: 189, b: 248 },
  },
  {
    boxId: 5,
    name: "Zorp",
    emoji: "👾",
    hex: "#A855F7",
    softBg: "#F3E8FF",
    rgb: { r: 168, g: 85, b: 247 },
  },
  {
    boxId: 6,
    name: "Bloop",
    emoji: "🐙",
    hex: "#FB7185",
    softBg: "#FFE4E6",
    rgb: { r: 251, g: 113, b: 133 },
  },
  {
    boxId: 7,
    name: "Foxy",
    emoji: "🦊",
    hex: "#F97316",
    softBg: "#FFEDD5",
    rgb: { r: 249, g: 115, b: 22 },
  },
  {
    boxId: 8,
    name: "Puff",
    emoji: "🐻",
    hex: "#F59E0B",
    softBg: "#FEF3C7",
    rgb: { r: 245, g: 158, b: 11 },
  },
  {
    boxId: 9,
    name: "Boo",
    emoji: "👻",
    hex: "#6366F1",
    softBg: "#E0E7FF",
    rgb: { r: 99, g: 102, b: 241 },
  },
  {
    boxId: 10,
    name: "Peep",
    emoji: "🐥",
    hex: "#14B8A6",
    softBg: "#CCFBF1",
    rgb: { r: 20, g: 184, b: 166 },
  },
];

export function getCharacter(boxId: number): CartoonCharacter {
  return (
    ROSTER.find((c) => c.boxId === boxId) ?? {
      boxId,
      name: `Box #${boxId}`,
      emoji: "🕹️",
      hex: "#38BDF8",
      softBg: "#E0F2FE",
      rgb: { r: 56, g: 189, b: 248 },
    }
  );
}

export function rgbToCss(color: RgbColor): string {
  return `rgb(${color.r}, ${color.g}, ${color.b})`;
}
