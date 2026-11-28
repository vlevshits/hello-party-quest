import { useEffect, useRef } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useLatest } from "../../hooks/infra/useLatest";
import { useProjectorReceiver } from "../../hooks/projector/useProjectorReceiver";
import {
  SettingsProvider,
  useProjectorSettingsContext,
} from "../../contexts/SettingsContext";
import { useTheme } from "../../contexts/ThemeContext";
import { ProjectorView } from "../ProjectorView";

function ProjectorAppContent() {
  const { language: storedLanguage, setLanguage } = useI18n();
  const { theme: storedTheme, setTheme } = useTheme();
  const settings = useProjectorSettingsContext();

  const synced = useProjectorReceiver({
    language: storedLanguage,
    theme: storedTheme,
    projectorZoom: settings.zoom,
    projectorTitle: settings.title,
    projectorBgImage: settings.bgImage,
    projectorShowHeader: settings.showHeader,
    projectorShowFooter: settings.showFooter,
    projectorColumns: settings.columns,
  });

  const storedLanguageRef = useLatest(storedLanguage);
  const storedThemeRef = useLatest(storedTheme);
  const lastAppliedLanguageRef = useRef(synced.language);
  const lastAppliedThemeRef = useRef(synced.theme);

  useEffect(() => {
    if (synced.language === lastAppliedLanguageRef.current) return;
    lastAppliedLanguageRef.current = synced.language;
    if (synced.language !== storedLanguageRef.current) {
      setLanguage(synced.language);
    }
  }, [synced.language, setLanguage, storedLanguageRef]);

  useEffect(() => {
    if (!synced.theme || synced.theme === lastAppliedThemeRef.current) return;
    lastAppliedThemeRef.current = synced.theme;
    if (synced.theme !== storedThemeRef.current) {
      setTheme(synced.theme);
    }
  }, [synced.theme, setTheme, storedThemeRef]);

  useEffect(() => {
    document.documentElement.classList.add("projector-view");
    document.documentElement.setAttribute("data-view", "projector");
    document.documentElement.style.fontSize = `${(synced.projectorZoom || 2) * 100}%`;

    return () => {
      document.documentElement.classList.remove("projector-view");
      document.documentElement.removeAttribute("data-view");
      document.documentElement.style.fontSize = "";
    };
  }, [synced.projectorZoom]);

  return (
    <ProjectorView
      snapshot={{
        mode: synced.mode,
        boxes: synced.boxes,
        isConnected: synced.isConnected,
        isConnecting: synced.isConnecting,
        gameState: synced.gameState,
      }}
      display={{
        title: synced.projectorTitle,
        bgImage: synced.projectorBgImage,
        showHeader: synced.projectorShowHeader,
        showFooter: synced.projectorShowFooter,
        columns: synced.projectorColumns,
      }}
    />
  );
}

export default function ProjectorApp() {
  return (
    <SettingsProvider>
      <ProjectorAppContent />
    </SettingsProvider>
  );
}
