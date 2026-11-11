import { useState, useEffect } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useProjectorSync } from "../../hooks/useProjectorSync";
import { ProjectorView } from "../ProjectorView";
import { ButtonBox, GameStateSync, OperatingMode } from "../../modes/types";

export default function ProjectorApp() {
  const { language, setLanguage, t } = useI18n();

  const [mode, setMode] = useState<OperatingMode>(OperatingMode.Simple);
  const [boxes, setBoxes] = useState<ButtonBox[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [gameState, setGameState] = useState<GameStateSync>({});

  const [projectorZoom, setProjectorZoom] = useState<number>(() => {
    const saved = localStorage.getItem("quest_hub_projector_zoom");
    const parsed = saved ? parseFloat(saved) : 2;
    return Number.isNaN(parsed) || parsed < 1 || parsed > 3 ? 2 : parsed;
  });

  const [projectorTitle, setProjectorTitle] = useState<string>(() => {
    return localStorage.getItem("quest_hub_projector_title") || "";
  });

  const [projectorBgImage, setProjectorBgImage] = useState<string | null>(() => {
    return localStorage.getItem("quest_hub_projector_bg") || null;
  });

  const [projectorShowHeader, setProjectorShowHeader] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_projector_show_header") !== "false";
  });

  const [projectorShowFooter, setProjectorShowFooter] = useState<boolean>(() => {
    return localStorage.getItem("quest_hub_projector_show_footer") !== "false";
  });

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

