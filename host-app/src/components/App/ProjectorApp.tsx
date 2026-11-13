import { useState, useEffect } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useProjectorSync } from "../../hooks/useProjectorSync";
import { useProjectorSettings } from "../../hooks/useProjectorSettings";
import { ProjectorView } from "../ProjectorView";
import { ButtonBox, GameStateSync, OperatingMode } from "../../modes/types";

export default function ProjectorApp() {
  const { language, setLanguage, t } = useI18n();

  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);
  const [boxes, setBoxes] = useState<ButtonBox[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [gameState, setGameState] = useState<GameStateSync>({});

  const {
    zoom: projectorZoom,
    setZoom: setProjectorZoom,
    title: projectorTitle,
    setTitle: setProjectorTitle,
    bgImage: projectorBgImage,
    setBgImage: setProjectorBgImage,
    showHeader: projectorShowHeader,
    setShowHeader: setProjectorShowHeader,
    showFooter: projectorShowFooter,
    setShowFooter: setProjectorShowFooter,
  } = useProjectorSettings();

  useEffect(() => {
    document.documentElement.classList.add("projector-view");
    document.documentElement.setAttribute("data-view", "projector");
    document.documentElement.style.fontSize = `${(projectorZoom || 2) * 100}%`;

    return () => {
      document.documentElement.classList.remove("projector-view");
      document.documentElement.removeAttribute("data-view");
      document.documentElement.style.fontSize = "";
    };
  }, [projectorZoom]);

  useProjectorSync(true, {
    mode,
    setMode,
    boxes,
    setBoxes,
    isConnected,
    setIsConnected,
    isConnecting,
    setIsConnecting,
    gameState,
    setGameState,
    language,
    setLanguage,
    projectorZoom,
    setProjectorZoom,
    projectorTitle,
    setProjectorTitle,
    projectorBgImage,
    setProjectorBgImage,
    projectorShowHeader,
    setProjectorShowHeader,
    projectorShowFooter,
    setProjectorShowFooter,
  });

  return (
    <ProjectorView
      mode={mode}
      boxes={boxes}
      language={language}
      t={t}
      isConnected={isConnected}
      projectorZoom={projectorZoom}
      projectorTitle={projectorTitle}
      projectorBgImage={projectorBgImage}
      projectorShowHeader={projectorShowHeader}
      projectorShowFooter={projectorShowFooter}
      {...gameState}
    />
  );
}

