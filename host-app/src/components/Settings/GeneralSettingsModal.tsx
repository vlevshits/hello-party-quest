import { useState } from "react";
import { Tv, Palette, SlidersHorizontal, Check, Volume2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Language, TranslateFn } from "../../hooks/useI18n";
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
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 2500);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl h-[85vh] max-h-[85vh] flex flex-col min-h-0 bg-zinc-950/95 border-zinc-800/80 backdrop-blur-2xl text-zinc-100 rounded-3xl p-6 shadow-2xl overflow-hidden">
        <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b border-zinc-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight">
                {t("appearanceSettingsTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-400">
                {t("appearanceSettingsDesc")}
              </DialogDescription>
            </div>
          </div>

          {feedbackMessage && (
            <Badge
              variant="outline"
              className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30 animate-in fade-in"
            >
              <Check className="w-3 h-3 mr-1" />
              {feedbackMessage}
            </Badge>
          )}
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as SettingsTabId)}
          className="flex-1 flex flex-col min-h-0 mt-3 overflow-hidden"
        >
          <TabsList className="grid grid-cols-3 h-auto bg-zinc-900/60 p-1 rounded-2xl border border-zinc-800/80 shrink-0">
            <TabsTrigger
              value={SettingsTabId.Projector}
              className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Tv className="w-3.5 h-3.5 text-sky-400" />
              {t("projectorSettingsTab")}
            </TabsTrigger>
            <TabsTrigger
              value={SettingsTabId.Lighting}
              className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              {t("backlightSettingsTab")}
            </TabsTrigger>
            <TabsTrigger
              value={SettingsTabId.Audio}
              className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              {t("soundSettingsTab")}
            </TabsTrigger>
          </TabsList>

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
        </Tabs>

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
      </DialogContent>
    </Dialog>
  );
}
