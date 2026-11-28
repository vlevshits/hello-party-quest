import { useState } from "react";
import { Tv, Palette, SlidersHorizontal, Volume2 } from "lucide-react";
import {
  ModalShell,
  TabsContent,
  Button,
} from "@/components/ui";
import { useT } from "../../contexts/I18nContext";
import { useTransientMessage } from "../../hooks/infra/useTransientMessage";
import { SettingsTabId } from "../../types/enums";
import { ProjectorTab } from "./tabs/ProjectorTab";
import { LightingTab } from "./tabs/LightingTab";
import { AudioTab } from "./tabs/AudioTab";

interface GeneralSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GeneralSettingsModal({
  isOpen,
  onClose,
}: GeneralSettingsModalProps) {
  const t = useT();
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
            icon: <Tv className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />,
          },
          {
            value: SettingsTabId.Lighting,
            label: t("backlightSettingsTab"),
            icon: <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
          },
          {
            value: SettingsTabId.Audio,
            label: t("soundSettingsTab"),
            icon: <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />,
          },
        ],
      }}
    >
      <TabsContent
        value={SettingsTabId.Projector}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <ProjectorTab onShowNotification={showNotification} />
      </TabsContent>

      <TabsContent
        value={SettingsTabId.Lighting}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <LightingTab />
      </TabsContent>

      <TabsContent
        value={SettingsTabId.Audio}
        className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
      >
        <AudioTab onShowNotification={showNotification} />
      </TabsContent>

      <div className="flex justify-end pt-3 border-t border-border/80 mt-3 shrink-0">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          className="min-h-11 px-5 text-xs text-muted-foreground hover:text-foreground rounded-xl"
        >
          {t("close")}
        </Button>
      </div>
    </ModalShell>
  );
}
