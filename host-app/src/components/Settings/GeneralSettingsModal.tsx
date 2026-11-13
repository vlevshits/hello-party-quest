import { useState } from "react";
import { Tv, Palette, SlidersHorizontal, Volume2 } from "lucide-react";
import {
  ModalShell,
  TabsContent,
  Button,
} from "@/components/ui";
import { Language, TranslateFn } from "../../hooks/useI18n";
import { useTransientMessage } from "../../hooks/infra/useTransientMessage";
import { ButtonAnimationMode, SettingsTabId } from "../../types/enums";
import { DEFAULT_PALETTE_ID } from "../../constants";
import { ProjectorTab } from "./tabs/ProjectorTab";
import { LightingTab } from "./tabs/LightingTab";
import { AudioTab } from "./tabs/AudioTab";

interface GeneralSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectorZoom: number;
  onProjectorZoomChange: (zoom: number) => void;
  projectorTitle: string;
  onProjectorTitleChange: (title: string) => void;
  projectorBgImage: string | null;
  onProjectorBgImageChange: (bg: string | null) => void;
  projectorShowHeader?: boolean;
  onProjectorShowHeaderChange?: (show: boolean) => void;
  projectorShowFooter?: boolean;
  onProjectorShowFooterChange?: (show: boolean) => void;
  selectedPaletteId: string | null;
  onSelectPalette: (paletteId: string) => void;
  onTurnOffAll: () => void;
  selectedAnimationMode: ButtonAnimationMode;
  onSelectAnimationMode: (mode: ButtonAnimationMode) => void;
  language: Language;
  t: TranslateFn;
}

export function GeneralSettingsModal({
  isOpen,
  onClose,
  projectorZoom,
  onProjectorZoomChange,
  projectorTitle,
  onProjectorTitleChange,
  projectorBgImage,
  onProjectorBgImageChange,
  projectorShowHeader = true,
  onProjectorShowHeaderChange = () => { },
  projectorShowFooter = true,
  onProjectorShowFooterChange = () => { },
  selectedPaletteId = DEFAULT_PALETTE_ID,
  onSelectPalette,
  onTurnOffAll,
  selectedAnimationMode = ButtonAnimationMode.Breathing,
  onSelectAnimationMode,
  t,
}: GeneralSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(SettingsTabId.Projector);
  const { message: feedbackMessage, show: showNotification } = useTransientMessage(2500);

  return (
    <ModalShell<SettingsTabId>
      open={isOpen}
      onClose={onClose}
      closeLabel={t("close")}
      icon={<SlidersHorizontal className="w-5 h-5" />}
      tone="sky"
      title={t("appearanceSettingsTitle")}
      description={t("appearanceSettingsDesc")}
      feedback={{ message: feedbackMessage }}
      size="lg"
      tabs={{
        value: activeTab,
        onValueChange: setActiveTab,
        items: [
          {
            value: SettingsTabId.Projector,
            label: t("projectorSettingsTab"),
            icon: <Tv className="w-3.5 h-3.5 text-sky-400" />,
          },
          {
            value: SettingsTabId.Lighting,
            label: t("backlightSettingsTab"),
            icon: <Palette className="w-3.5 h-3.5 text-amber-400" />,
          },
          {
            value: SettingsTabId.Audio,
            label: t("soundSettingsTab"),
            icon: <Volume2 className="w-3.5 h-3.5 text-emerald-400" />,
          },
        ],
      }}
    >
      <TabsContent
        value={SettingsTabId.Projector}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <ProjectorTab
          projectorZoom={projectorZoom}
          onProjectorZoomChange={onProjectorZoomChange}
          projectorTitle={projectorTitle}
          onProjectorTitleChange={onProjectorTitleChange}
          projectorBgImage={projectorBgImage}
          onProjectorBgImageChange={onProjectorBgImageChange}
          projectorShowHeader={projectorShowHeader}
          onProjectorShowHeaderChange={onProjectorShowHeaderChange}
          projectorShowFooter={projectorShowFooter}
          onProjectorShowFooterChange={onProjectorShowFooterChange}
          onShowNotification={showNotification}
          t={t}
        />
      </TabsContent>

      <TabsContent
        value={SettingsTabId.Lighting}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <LightingTab
          selectedPaletteId={selectedPaletteId}
          onSelectPalette={onSelectPalette}
          onTurnOffAll={onTurnOffAll}
          selectedAnimationMode={selectedAnimationMode}
          onSelectAnimationMode={onSelectAnimationMode}
          t={t}
        />
      </TabsContent>

      <TabsContent
        value={SettingsTabId.Audio}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <AudioTab onShowNotification={showNotification} t={t} />
      </TabsContent>

      <div className="flex justify-end pt-3 border-t border-zinc-800/80 mt-3 shrink-0">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          className="min-h-11 px-5 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
        >
          {t("close")}
        </Button>
      </div>
    </ModalShell>
  );
}
