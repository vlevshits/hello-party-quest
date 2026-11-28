import React, { createContext, useContext, useMemo } from "react";
import { DEFAULT_PALETTE_ID } from "@/constants";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { useProjectorSettings } from "@/hooks/useProjectorSettings";
import { booleanCodec } from "@/lib/storage";
import { ButtonAnimationMode, ProjectorColumns, StorageKey } from "@/types/enums";

export interface ProjectorSettingsState {
  zoom: number;
  title: string;
  bgImage: string | null;
  showHeader: boolean;
  showFooter: boolean;
  columns: ProjectorColumns;
}

export interface SettingsStateValue {
  projector: ProjectorSettingsState;
  isTestMode: boolean;
}

export interface SettingsActionsValue {
  setProjectorZoom: (zoom: number) => void;
  setProjectorTitle: (title: string) => void;
  setProjectorBgImage: (bgImage: string | null) => void;
  setProjectorShowHeader: (show: boolean) => void;
  setProjectorShowFooter: (show: boolean) => void;
  setProjectorColumns: (columns: ProjectorColumns) => void;
  setProjector: (partial: Partial<ProjectorSettingsState>) => void;
  setTestMode: (value: boolean) => void;
}

export interface LightingStateValue {
  selectedPaletteId: string | null;
  selectedAnimationMode: ButtonAnimationMode;
}

export interface LightingActionsValue {
  selectPalette: (paletteId: string) => void;
  selectAnimationMode: (mode: ButtonAnimationMode) => void;
  turnOffAllStandbyColors: () => void;
}

const SettingsStateContext = createContext<SettingsStateValue | null>(null);
const SettingsActionsContext = createContext<SettingsActionsValue | null>(null);
const LightingStateContext = createContext<LightingStateValue | null>(null);
const LightingActionsContext = createContext<LightingActionsValue | null>(null);

const TEST_MODE_CODEC = booleanCodec(false);

const DEFAULT_LIGHTING_STATE: LightingStateValue = {
  selectedPaletteId: DEFAULT_PALETTE_ID,
  selectedAnimationMode: ButtonAnimationMode.Breathing,
};

const noop = () => {};

const DEFAULT_LIGHTING_ACTIONS: LightingActionsValue = {
  selectPalette: noop,
  selectAnimationMode: noop,
  turnOffAllStandbyColors: noop,
};

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const projectorSettings = useProjectorSettings();
  const [isTestMode, setIsTestMode] = usePersistentState(
    StorageKey.TestMode,
    TEST_MODE_CODEC
  );

  const setProjectorZoom = useEventCallback((zoom: number) => {
    projectorSettings.setZoom(zoom);
  });

  const setProjectorTitle = useEventCallback((title: string) => {
    projectorSettings.setTitle(title);
  });

  const setProjectorBgImage = useEventCallback((bgImage: string | null) => {
    projectorSettings.setBgImage(bgImage);
  });

  const setProjectorShowHeader = useEventCallback((show: boolean) => {
    projectorSettings.setShowHeader(show);
  });

  const setProjectorShowFooter = useEventCallback((show: boolean) => {
    projectorSettings.setShowFooter(show);
  });

  const setProjectorColumns = useEventCallback((columns: ProjectorColumns) => {
    projectorSettings.setColumns(columns);
  });

  const setProjector = useEventCallback((partial: Partial<ProjectorSettingsState>) => {
    if (partial.zoom !== undefined) projectorSettings.setZoom(partial.zoom);
    if (partial.title !== undefined) projectorSettings.setTitle(partial.title);
    if (partial.bgImage !== undefined) projectorSettings.setBgImage(partial.bgImage);
    if (partial.showHeader !== undefined) projectorSettings.setShowHeader(partial.showHeader);
    if (partial.showFooter !== undefined) projectorSettings.setShowFooter(partial.showFooter);
    if (partial.columns !== undefined) projectorSettings.setColumns(partial.columns);
  });

  const setTestMode = useEventCallback((value: boolean) => {
    setIsTestMode(value);
  });

  const stateValue = useMemo<SettingsStateValue>(
    () => ({
      projector: {
        zoom: projectorSettings.zoom,
        title: projectorSettings.title,
        bgImage: projectorSettings.bgImage,
        showHeader: projectorSettings.showHeader,
        showFooter: projectorSettings.showFooter,
        columns: projectorSettings.columns,
      },
      isTestMode,
    }),
    [
      projectorSettings.zoom,
      projectorSettings.title,
      projectorSettings.bgImage,
      projectorSettings.showHeader,
      projectorSettings.showFooter,
      projectorSettings.columns,
      isTestMode,
    ]
  );

  const actionsValue = useMemo<SettingsActionsValue>(
    () => ({
      setProjectorZoom,
      setProjectorTitle,
      setProjectorBgImage,
      setProjectorShowHeader,
      setProjectorShowFooter,
      setProjectorColumns,
      setProjector,
      setTestMode,
    }),
    [
      setProjectorZoom,
      setProjectorTitle,
      setProjectorBgImage,
      setProjectorShowHeader,
      setProjectorShowFooter,
      setProjectorColumns,
      setProjector,
      setTestMode,
    ]
  );

  return (
    <SettingsStateContext.Provider value={stateValue}>
      <SettingsActionsContext.Provider value={actionsValue}>
        <LightingStateContext.Provider value={DEFAULT_LIGHTING_STATE}>
          <LightingActionsContext.Provider value={DEFAULT_LIGHTING_ACTIONS}>
            {children}
          </LightingActionsContext.Provider>
        </LightingStateContext.Provider>
      </SettingsActionsContext.Provider>
    </SettingsStateContext.Provider>
  );
}

export interface SettingsLightingProviderProps {
  selectedPaletteId: string | null;
  selectedAnimationMode: ButtonAnimationMode;
  onSelectPalette: (paletteId: string) => void;
  onSelectAnimationMode: (mode: ButtonAnimationMode) => void;
  onTurnOffAll: () => void;
  children: React.ReactNode;
}

export function SettingsLightingProvider({
  selectedPaletteId,
  selectedAnimationMode,
  onSelectPalette,
  onSelectAnimationMode,
  onTurnOffAll,
  children,
}: SettingsLightingProviderProps) {
  const selectPalette = useEventCallback(onSelectPalette);
  const selectAnimationMode = useEventCallback(onSelectAnimationMode);
  const turnOffAllStandbyColors = useEventCallback(onTurnOffAll);

  const stateValue = useMemo<LightingStateValue>(
    () => ({
      selectedPaletteId,
      selectedAnimationMode,
    }),
    [selectedPaletteId, selectedAnimationMode]
  );

  const actionsValue = useMemo<LightingActionsValue>(
    () => ({
      selectPalette,
      selectAnimationMode,
      turnOffAllStandbyColors,
    }),
    [selectPalette, selectAnimationMode, turnOffAllStandbyColors]
  );

  return (
    <LightingStateContext.Provider value={stateValue}>
      <LightingActionsContext.Provider value={actionsValue}>
        {children}
      </LightingActionsContext.Provider>
    </LightingStateContext.Provider>
  );
}

export function useSettingsState(): SettingsStateValue {
  const ctx = useContext(SettingsStateContext);
  if (!ctx) {
    throw new Error("useSettingsState must be used within a SettingsProvider");
  }
  return ctx;
}

export function useSettingsActions(): SettingsActionsValue {
  const ctx = useContext(SettingsActionsContext);
  if (!ctx) {
    throw new Error("useSettingsActions must be used within a SettingsProvider");
  }
  return ctx;
}

export function useProjectorSettingsContext(): ProjectorSettingsState {
  return useSettingsState().projector;
}

export function useLightingSettings(): LightingStateValue {
  const ctx = useContext(LightingStateContext);
  if (!ctx) {
    throw new Error("useLightingSettings must be used within a SettingsProvider");
  }
  return ctx;
}

export function useLightingActions(): LightingActionsValue {
  const ctx = useContext(LightingActionsContext);
  if (!ctx) {
    throw new Error("useLightingActions must be used within a SettingsProvider");
  }
  return ctx;
}
