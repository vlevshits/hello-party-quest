import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  booleanCodec,
  clampedNumberCodec,
  enumCodec,
  jsonCodec,
  nullableStringCodec,
  stringCodec,
} from "@/lib/storage";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { useProjectorSettings } from "@/hooks/useProjectorSettings";
import { LanguageCode, ProjectorColumns, StorageKey } from "@/types/enums";

describe("storage codecs", () => {
  it("booleanCodec round-trips and preserves exact 'true'/'false' format", () => {
    const trueDefault = booleanCodec(true);
    expect(trueDefault.parse(null)).toBe(true);
    expect(trueDefault.parse("true")).toBe(true);
    expect(trueDefault.parse("false")).toBe(false);
    expect(trueDefault.parse("anything")).toBe(true);
    expect(trueDefault.serialize(true)).toBe("true");
    expect(trueDefault.serialize(false)).toBe("false");

    const falseDefault = booleanCodec(false);
    expect(falseDefault.parse(null)).toBe(false);
    expect(falseDefault.parse("true")).toBe(true);
    expect(falseDefault.parse("false")).toBe(false);
    expect(falseDefault.parse("anything")).toBe(false);
    expect(falseDefault.serialize(true)).toBe("true");
    expect(falseDefault.serialize(false)).toBe("false");
  });

  it("clampedNumberCodec parses valid floats, falls back on NaN/out-of-range, and serializes", () => {
    const zoomCodec = clampedNumberCodec(1, 3, 2);
    expect(zoomCodec.parse(null)).toBe(2);
    expect(zoomCodec.parse("")).toBe(2);
    expect(zoomCodec.parse("invalid")).toBe(2);
    expect(zoomCodec.parse("0.5")).toBe(2);
    expect(zoomCodec.parse("3.5")).toBe(2);
    expect(zoomCodec.parse("1")).toBe(1);
    expect(zoomCodec.parse("1.5")).toBe(1.5);
    expect(zoomCodec.parse("3")).toBe(3);
    expect(zoomCodec.serialize(1.5)).toBe("1.5");
  });

  it("stringCodec and nullableStringCodec round-trip", () => {
    const str = stringCodec("fallback");
    expect(str.parse(null)).toBe("fallback");
    expect(str.parse("")).toBe("");
    expect(str.parse("hello")).toBe("hello");
    expect(str.serialize("hello")).toBe("hello");

    const nullable = nullableStringCodec();
    expect(nullable.parse(null)).toBeNull();
    expect(nullable.parse("")).toBeNull();
    expect(nullable.parse("bg.png")).toBe("bg.png");
    expect(nullable.serialize("bg.png")).toBe("bg.png");
    expect(nullable.serialize(null)).toBeNull();
    expect(nullable.serialize("")).toBeNull();
  });

  it("enumCodec validates against allowed values", () => {
    const langCodec = enumCodec([LanguageCode.En, LanguageCode.Ru] as const, LanguageCode.En);
    expect(langCodec.parse(null)).toBe(LanguageCode.En);
    expect(langCodec.parse("ru")).toBe(LanguageCode.Ru);
    expect(langCodec.parse("fr")).toBe(LanguageCode.En);
    expect(langCodec.serialize(LanguageCode.Ru)).toBe("ru");
  });

  it("jsonCodec parses, validates, and serializes JSON", () => {
    interface Sample {
      count: number;
    }
    const isSample = (v: unknown): v is Sample =>
      typeof v === "object" && v !== null && typeof (v as Sample).count === "number";
    const codec = jsonCodec<Sample>({ count: 0 }, isSample);

    expect(codec.parse(null)).toEqual({ count: 0 });
    expect(codec.parse("not-json")).toEqual({ count: 0 });
    expect(codec.parse('{"count":"bad"}')).toEqual({ count: 0 });
    expect(codec.parse('{"count":42}')).toEqual({ count: 42 });
    expect(codec.serialize({ count: 7 })).toBe('{"count":7}');
  });
});

describe("usePersistentState", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("supports functional updaters and persists to localStorage", () => {
    const { result } = renderHook(() =>
      usePersistentState(StorageKey.ProjectorZoom, clampedNumberCodec(1, 3, 2))
    );

    expect(result.current[0]).toBe(2);

    act(() => {
      result.current[1]((prev) => prev + 0.5);
    });

    expect(result.current[0]).toBe(2.5);
    expect(window.localStorage.getItem(StorageKey.ProjectorZoom)).toBe("2.5");
  });

  it("removes the key when serialize returns null", () => {
    window.localStorage.setItem(StorageKey.ProjectorBg, "data:image/png;base64,abc");

    const { result } = renderHook(() =>
      usePersistentState(StorageKey.ProjectorBg, nullableStringCodec())
    );

    expect(result.current[0]).toBe("data:image/png;base64,abc");

    act(() => {
      result.current[1](null);
    });

    expect(result.current[0]).toBeNull();
    expect(window.localStorage.getItem(StorageKey.ProjectorBg)).toBeNull();
  });

  it("syncs across windows on 'storage' event when sync is true", () => {
    const { result } = renderHook(() =>
      usePersistentState(StorageKey.ProjectorTitle, stringCodec(""), { sync: true })
    );

    expect(result.current[0]).toBe("");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: StorageKey.ProjectorTitle,
          newValue: "Grand Finale",
        })
      );
    });

    expect(result.current[0]).toBe("Grand Finale");
  });
});

describe("useProjectorSettings", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("provides expected defaults and persists updates", () => {
    const { result } = renderHook(() => useProjectorSettings());

    expect(result.current.zoom).toBe(2);
    expect(result.current.title).toBe("");
    expect(result.current.bgImage).toBeNull();
    expect(result.current.showHeader).toBe(true);
    expect(result.current.showFooter).toBe(true);
    expect(result.current.columns).toBe(ProjectorColumns.Auto);

    act(() => {
      result.current.setZoom(1.5);
      result.current.setTitle("Quiz Night");
      result.current.setBgImage("https://example.com/bg.jpg");
      result.current.setShowHeader(false);
      result.current.setShowFooter(false);
      result.current.setColumns(ProjectorColumns.Three);
    });

    expect(window.localStorage.getItem(StorageKey.ProjectorZoom)).toBe("1.5");
    expect(window.localStorage.getItem(StorageKey.ProjectorTitle)).toBe("Quiz Night");
    expect(window.localStorage.getItem(StorageKey.ProjectorBg)).toBe("https://example.com/bg.jpg");
    expect(window.localStorage.getItem(StorageKey.ProjectorShowHeader)).toBe("false");
    expect(window.localStorage.getItem(StorageKey.ProjectorShowFooter)).toBe("false");
    expect(window.localStorage.getItem(StorageKey.ProjectorColumns)).toBe(ProjectorColumns.Three);
  });

  it("loads legacy seeded localStorage values unchanged", () => {
    window.localStorage.setItem(StorageKey.ProjectorZoom, "invalid");
    window.localStorage.setItem(StorageKey.ProjectorTitle, "Legacy");
    window.localStorage.setItem(StorageKey.ProjectorBg, "");
    window.localStorage.setItem(StorageKey.ProjectorShowHeader, "false");
    window.localStorage.setItem(StorageKey.ProjectorShowFooter, "true");
    window.localStorage.setItem(StorageKey.ProjectorColumns, "99");

    const { result } = renderHook(() => useProjectorSettings());

    expect(result.current.zoom).toBe(2);
    expect(result.current.title).toBe("Legacy");
    expect(result.current.bgImage).toBeNull();
    expect(result.current.showHeader).toBe(false);
    expect(result.current.showFooter).toBe(true);
    expect(result.current.columns).toBe(ProjectorColumns.Auto);
  });
});
