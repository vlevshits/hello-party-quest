import { PanelLeft, PanelLeftClose, Cpu, Languages, FlaskConical, Radio, Wifi } from "lucide-react";
import { Language } from "../hooks/useI18n";

interface IpadToolbarProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isConnected: boolean;
  isConnecting: boolean;
  activeDevicesCount: number;
  isTestMode: boolean;
  onToggleTestMode: (val: boolean) => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  t: (key: any) => string;
}

export function IpadToolbar({
  isSidebarOpen,
  onToggleSidebar,
  isConnected,
  isConnecting,
  activeDevicesCount,
  isTestMode,
  onToggleTestMode,
  language,
  onLanguageChange,
  t,
}: IpadToolbarProps) {

  return (
    <header
      style={{
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
      className="bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80 shrink-0 select-none z-30"
    >
      <div className="h-14 px-4 flex items-center justify-between">
        {/* Left section: Sidebar toggle & Title */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="p-2 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-zinc-100 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            title={`${t("toggleSidebar")} (⌘B)`}
          >
            {isSidebarOpen ? (
              <PanelLeftClose className="w-4 h-4 text-amber-400" />
            ) : (
              <PanelLeft className="w-4 h-4 text-amber-400 animate-pulse" />
            )}
          </button>

          <div className="h-4 w-[1px] bg-zinc-800" />

          <div className="flex flex-col justify-center">
            <h1 className="text-xs font-extrabold tracking-wider uppercase text-zinc-100 font-sans leading-none">
              {t("questHub")}
            </h1>
            <span className="text-[9px] uppercase font-mono tracking-widest text-zinc-500 leading-tight mt-0.5">
              {t("appSubtitle")}
            </span>
          </div>
        </div>

        {/* Right section: System Status & Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Connection status badge */}
          <div className="h-8 px-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 flex items-center gap-2 text-xs font-mono">
            {isConnected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline text-[11px] text-emerald-400 font-semibold">
                  {t("receiverConnected")}
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />
              </>
            ) : isConnecting ? (
              <>
                <Radio className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                <span className="hidden sm:inline text-[11px] text-amber-400 font-semibold">
                  {t("connecting")}
                </span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-zinc-500" />
                <span className="hidden sm:inline text-[11px] text-zinc-500 font-semibold">
                  {t("inactive")}
                </span>
              </>
            )}
          </div>

          {/* Active nodes count */}
          <div className="h-8 px-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 flex items-center gap-1.5 text-xs font-mono text-zinc-300">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-bold text-zinc-100 bg-zinc-800 px-1.5 py-0.5 rounded-md text-[10px]">
              {activeDevicesCount}
            </span>
          </div>

          {/* Test Mode toggle button */}
          <button
            type="button"
            onClick={() => onToggleTestMode(!isTestMode)}
            className={`h-8 px-2.5 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
              isTestMode
                ? "bg-purple-500/20 border-purple-500/60 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.3)]"
                : "bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200"
            }`}
            title={t("testModeDesc")}
          >
            <FlaskConical className={`w-3.5 h-3.5 ${isTestMode ? "text-purple-400 animate-bounce" : "text-zinc-400"}`} />
            <span className="hidden md:inline text-[11px] font-sans font-medium">
              {t("testMode")}
            </span>
          </button>

          {/* Language switcher */}
          <button
            type="button"
            onClick={() => onLanguageChange(language === "en" ? "ru" : "en")}
            className="h-8 px-2.5 rounded-xl bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800/80 text-zinc-300 hover:text-zinc-100 text-xs font-mono flex items-center gap-1.5 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            title="Switch Language"
          >
            <Languages className="w-3.5 h-3.5 text-sky-400" />
            <span className="font-bold text-[11px] uppercase">{language}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
