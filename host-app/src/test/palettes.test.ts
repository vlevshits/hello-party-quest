import { describe, it, expect } from "vitest";
import { PALETTE_OFF_ID } from "@/constants";
import {
  COLOR_PALETTE_PRESETS,
  getDistinctPaletteColors,
  isLightHexColor,
  normalizeHexColor,
  pickNextUnusedTeamColor,
} from "@/data/palettes";

describe("palettes helpers", () => {
  describe("normalizeHexColor", () => {
    it("trims, lowercases, and expands #rgb shorthand to #rrggbb", () => {
      expect(normalizeHexColor("#FF00AA")).toBe("#ff00aa");
      expect(normalizeHexColor("  #AbCdEf  ")).toBe("#abcdef");
      expect(normalizeHexColor("#0f8")).toBe("#00ff88");
      expect(normalizeHexColor("  #Fa0  ")).toBe("#ffaa00");
    });

    it("returns fallback for null, undefined, or invalid hex values", () => {
      expect(normalizeHexColor(null)).toBe("#38bdf8");
      expect(normalizeHexColor(undefined)).toBe("#38bdf8");
      expect(normalizeHexColor("")).toBe("#38bdf8");
      expect(normalizeHexColor("ff0000")).toBe("#38bdf8");
      expect(normalizeHexColor("#12345")).toBe("#38bdf8");
      expect(normalizeHexColor("#1234567")).toBe("#38bdf8");
      expect(normalizeHexColor("#gggggg")).toBe("#38bdf8");
      expect(normalizeHexColor("invalid", "#112233")).toBe("#112233");
    });
  });

  describe("isLightHexColor", () => {
    it("identifies WCAG light colors vs dark colors accurately", () => {
      expect(isLightHexColor("#ffffff")).toBe(true);
      expect(isLightHexColor("#fff")).toBe(true);
      expect(isLightHexColor("#ffe600")).toBe(true);
      expect(isLightHexColor("#00f5ff")).toBe(true);
      expect(isLightHexColor("#38bdf8")).toBe(true);
      expect(isLightHexColor("#ff0055")).toBe(true);
      expect(isLightHexColor("#ff0000")).toBe(true);

      expect(isLightHexColor("#000000")).toBe(false);
      expect(isLightHexColor("#000")).toBe(false);
      expect(isLightHexColor("#991b1b")).toBe(false);
      expect(isLightHexColor("#0044ff")).toBe(false);
      expect(isLightHexColor("#9d00ff")).toBe(false);
      expect(isLightHexColor("invalid")).toBe(false);
    });
  });

  describe("getDistinctPaletteColors", () => {
    const vibrantNeon = COLOR_PALETTE_PRESETS[0].colors;

    it.each([
      "MONO_CYAN",
      "MONO_WHITE",
      "MONO_BLUE",
      "MONO_YELLOW",
      "MONO_PURPLE",
      "MONO_ORANGE",
      PALETTE_OFF_ID,
    ])("returns 8 distinct VIBRANT_NEON colors for %s", (presetId) => {
      const colors = getDistinctPaletteColors(presetId);
      expect(colors).toHaveLength(8);
      expect(new Set(colors).size).toBe(8);
      expect(colors).toEqual(vibrantNeon);
    });

    it.each(["VIBRANT_NEON", "HIGH_CONTRAST", "RETRO_ARCADE"])(
      "preserves distinct colors for multi-color preset %s",
      (presetId) => {
        const preset = COLOR_PALETTE_PRESETS.find((p) => p.id === presetId);
        const colors = getDistinctPaletteColors(presetId);
        expect(colors).toHaveLength(8);
        expect(new Set(colors).size).toBe(8);
        expect(colors).toEqual(preset?.colors);
      }
    );

    it("normalizes and deduplicates valid customColors when >= 2 distinct colors exist", () => {
      const result = getDistinctPaletteColors("MONO_CYAN", [
        "#FFF",
        "#ffffff",
        " #0f0 ",
        "invalid",
        "#00FF00",
        "#123456",
      ]);
      expect(result).toEqual(["#ffffff", "#00ff00", "#123456"]);
    });

    it("falls back when customColors yield fewer than 2 distinct valid colors", () => {
      expect(getDistinctPaletteColors("HIGH_CONTRAST", ["#fff", "#FFFFFF", "bad"])).toEqual(
        getDistinctPaletteColors("HIGH_CONTRAST")
      );
      expect(getDistinctPaletteColors("MONO_CYAN", ["bad"])).toEqual(vibrantNeon);
    });
  });

  describe("pickNextUnusedTeamColor", () => {
    const vibrantNeon = COLOR_PALETTE_PRESETS[0].colors;

    it("returns the first palette color when usedColors is empty", () => {
      expect(pickNextUnusedTeamColor(vibrantNeon, [])).toBe(vibrantNeon[0]);
    });

    it("skips exact matches and perceptually close colors", () => {
      // #ef4444 is close to #ff0000 (~97.5 < 110); #06b6d4 is close to #00f5ff (~76.5 < 110)
      const picked = pickNextUnusedTeamColor(vibrantNeon, ["#ef4444", "#06b6d4"]);
      expect(picked).toBe("#ffe600");
    });

    it("yields 8 distinct colors when adding 8 consecutive teams", () => {
      const pickedColors: string[] = [];
      for (let i = 0; i < 8; i++) {
        const next = pickNextUnusedTeamColor(
          vibrantNeon,
          pickedColors,
          pickedColors[pickedColors.length - 1]
        );
        pickedColors.push(next);
      }
      expect(pickedColors).toHaveLength(8);
      expect(new Set(pickedColors).size).toBe(8);
    });

    it("never repeats the immediately previous color on 9th+ consecutive picks", () => {
      const pickedColors: string[] = [...vibrantNeon];
      for (let i = 0; i < 6; i++) {
        const previousColor = pickedColors[pickedColors.length - 1];
        const next = pickNextUnusedTeamColor(vibrantNeon, pickedColors, previousColor);
        expect(next).not.toBe(previousColor);
        pickedColors.push(next);
      }

      // Also verify when the 8th color happens to be palette[0]
      const firstColor = vibrantNeon[0] ?? "#ff0000";
      const saturatedEndingWithFirst = [...vibrantNeon.slice(1), firstColor];
      const ninth = pickNextUnusedTeamColor(
        vibrantNeon,
        saturatedEndingWithFirst,
        firstColor
      );
      expect(ninth).not.toBe(firstColor);
    });

    it("falls back to VIBRANT_NEON when passed monochrome or empty paletteColors", () => {
      const next = pickNextUnusedTeamColor(["#00e5ff", "#00e5ff"], ["#ff0000"]);
      expect(next).toBe("#00f5ff");
    });
  });
});
