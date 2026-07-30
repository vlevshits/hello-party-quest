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
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center border border-sky-400/20 shadow-lg shadow-indigo-500/20 relative overflow-hidden">
          <div className="absolute inset-0 bg-sky-400/10 blur-md animate-pulse" />
          <Zap className="w-5 h-5 text-white animate-pulse relative z-10" />
        </div>
        <div>
          <h1 className="font-semibold text-sm tracking-wide text-zinc-200">QUEST HUB</h1>
          <p className="text-[10px] text-zinc-500 font-mono">{t("logoSub")}</p>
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
