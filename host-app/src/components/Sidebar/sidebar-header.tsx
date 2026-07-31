import { Zap } from "lucide-react";
import { Language } from "../../hooks/useI18n";
import { SegmentedButton } from "../ui/button/segmented-button";

interface SidebarHeaderProps {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: any) => string;
}

export function SidebarHeader({ language, setLanguage, t }: SidebarHeaderProps) {
  const languageOptions = [
    { value: "en" as Language, label: "EN" },
    { value: "ru" as Language, label: "RU" },
  ];

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-zinc-900/90 border border-zinc-700/80 flex items-center justify-center shadow-md shadow-black/40 relative overflow-hidden group">
          <div className="absolute inset-0 bg-amber-500/10 blur-sm opacity-50 group-hover:opacity-100 transition-opacity" />
          <Zap className="w-4.5 h-4.5 text-amber-400 relative z-10" />
        </div>
        <div>
          <h1 className="font-bold text-sm tracking-wider text-zinc-100 font-sans">QUEST HUB</h1>
          <p className="text-[10px] text-zinc-500 font-mono tracking-tight whitespace-nowrap">{t("logoSub")}</p>
        </div>
      </div>

      <SegmentedButton
        options={languageOptions}
        value={language}
        onChange={setLanguage}
      />
    </div>
  );
}
