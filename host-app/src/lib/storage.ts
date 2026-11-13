import { StorageKey } from "../types/enums";

export interface StorageCodec<T> {
  parse: (raw: string | null) => T;
  serialize: (value: T) => string | null;
}

export function readStorage(key: StorageKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: StorageKey, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or security errors (e.g. private browsing / restricted webview)
  }
}

export function booleanCodec(defaultValue: boolean): StorageCodec<boolean> {
  return {
    parse: (raw) => (defaultValue ? raw !== "false" : raw === "true"),
    serialize: (value) => (value ? "true" : "false"),
  };
}

export function clampedNumberCodec(
  min: number,
  max: number,
  defaultValue: number
): StorageCodec<number> {
  return {
    parse: (raw) => {
      if (raw === null || raw === "") return defaultValue;
      const parsed = parseFloat(raw);
      return Number.isNaN(parsed) || parsed < min || parsed > max ? defaultValue : parsed;
    },
    serialize: (value) => value.toString(),
  };
}

export function stringCodec(defaultValue: string): StorageCodec<string> {
  return {
    parse: (raw) => raw ?? defaultValue,
    serialize: (value) => value,
  };
}

export function nullableStringCodec(): StorageCodec<string | null> {
  return {
    parse: (raw) => raw || null,
    serialize: (value) => (value ? value : null),
  };
}

export function enumCodec<T extends string>(
  validValues: readonly T[],
  defaultValue: T
): StorageCodec<T> {
  return {
    parse: (raw) =>
      raw !== null && (validValues as readonly string[]).includes(raw)
        ? (raw as T)
        : defaultValue,
    serialize: (value) => value,
  };
}

export function jsonCodec<T>(
  defaultValue: T,
  validator?: (value: unknown) => value is T
): StorageCodec<T> {
  return {
    parse: (raw) => {
      if (raw === null) return defaultValue;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (validator && !validator(parsed)) return defaultValue;
        return parsed as T;
      } catch {
        return defaultValue;
      }
    },
    serialize: (value) => JSON.stringify(value),
  };
}
