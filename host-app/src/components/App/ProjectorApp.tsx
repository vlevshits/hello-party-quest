import { useEffect } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useProjectorReceiver } from "../../hooks/projector/useProjectorReceiver";
import { useProjectorSettings } from "../../hooks/useProjectorSettings";
import { ProjectorView } from "../ProjectorView";

export default function ProjectorApp() {
  const { language: storedLanguage, setLanguage, t } = useI18n();
  const settings = useProjectorSettings();

  const synced = useProjectorReceiver({
    language: storedLanguage,
    projectorZoom: settings.zoom,
    projectorTitle: settings.title,
    projectorBgImage: settings.bgImage,
    projectorShowHeader: settings.showHeader,
    projectorShowFooter: settings.showFooter,
  });

  useEffect(() => {
    if (synced.language !== storedLanguage) {
      setLanguage(synced.language);
    }
  }, [synced.language, storedLanguage, setLanguage]);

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
      mode={synced.mode}
      boxes={synced.boxes}
      language={synced.language}
      t={t}
      isConnected={synced.isConnected}
      projectorZoom={synced.projectorZoom}
      projectorTitle={synced.projectorTitle}
      projectorBgImage={synced.projectorBgImage}
      projectorShowHeader={synced.projectorShowHeader}
      projectorShowFooter={synced.projectorShowFooter}
      {...synced.gameState}
    />
  );
}
