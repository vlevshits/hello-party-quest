import React, { createContext, useContext, useEffect, useMemo } from "react";
import { enumCodec, readStorage } from "@/lib/storage";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { StorageKey, ThemeMode } from "@/types/enums";

export interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_MODES = [ThemeMode.Dark, ThemeMode.Light] as const;
const THEME_CODEC = enumCodec(THEME_MODES, ThemeMode.Dark);
const THEME_SYNC_OPTS = { sync: true };

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === ThemeMode.Dark);
  document.documentElement.setAttribute("data-theme", theme);
}

export function applyInitialTheme(): ThemeMode {
  const theme = THEME_CODEC.parse(readStorage(StorageKey.Theme));
  applyThemeToDocument(theme);
  return theme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = usePersistentState<ThemeMode>(
    StorageKey.Theme,
    THEME_CODEC,
    THEME_SYNC_OPTS
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useEventCallback((next: ThemeMode) => {
    setThemeState(next);
  });

  const toggleTheme = useEventCallback(() => {
    setThemeState((prev) => (prev === ThemeMode.Dark ? ThemeMode.Light : ThemeMode.Dark));
  });

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
