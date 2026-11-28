import { PanelLeft, PanelLeftClose, Languages, FlaskConical, Radio, Wifi, Pause, Play, Sun, Moon } from "lucide-react";
import { Button, Separator, Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui";
import { useI18n } from "../hooks/useI18n";
import { useConnectionState } from "../contexts/ConnectionContext";
import { useGameSessionActions, useGameSessionState } from "../contexts/GameSessionContext";
import { useSettingsActions, useSettingsState } from "../contexts/SettingsContext";
import { useShellUiActions, useShellUiState } from "../contexts/ShellUiContext";
import { useTheme } from "../contexts/ThemeContext";
import { LanguageCode, ThemeMode } from "../types/enums";

export function IpadToolbar() {
  const { language, setLanguage, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { isConnected, isConnecting } = useConnectionState();
  const { isTestMode } = useSettingsState();
  const { setTestMode: onToggleTestMode } = useSettingsActions();
  const { isSidebarOpen } = useShellUiState();
  const { toggleSidebar: onToggleSidebar } = useShellUiActions();
  const { isMasterPaused } = useGameSessionState();
  const { toggleMasterPause: onToggleMasterPause } = useGameSessionActions();
  const themeToggleLabel = theme === ThemeMode.Dark ? t("switchToLightTheme") : t("switchToDarkTheme");
  return (
    <TooltipProvider delayDuration={300}>
      <header
        style={{
          paddingTop: "env(safe-area-inset-top, 0px)",
          paddingLeft: "env(safe-area-inset-left, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
        }}
        className="bg-background/90 backdrop-blur-md border-b border-border/80 shrink-0 select-none z-30"
      >
        <div className="min-h-14 px-4 py-1.5 flex items-center justify-between gap-2">
          {/* Left section: Sidebar toggle & Title */}
          <div className="flex items-center gap-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("toggleSidebar")}
                  aria-expanded={isSidebarOpen}
                  onClick={onToggleSidebar}
                  className="bg-card/60 border-border/80"
                >
                  {isSidebarOpen ? (
                    <PanelLeftClose className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <PanelLeft className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-pulse" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {`${t("toggleSidebar")} (⌘B)`}
              </TooltipContent>
            </Tooltip>

            <Separator orientation="vertical" className="h-4" />

            <div className="flex flex-col justify-center">
              <h1 className="text-xs font-extrabold tracking-wider uppercase text-foreground font-sans leading-none">
                {t("questHub")}
              </h1>
              <span className="text-[9px] uppercase font-mono tracking-widest text-muted-foreground leading-tight mt-0.5">
                {t("appSubtitle")}
              </span>
            </div>
          </div>

          {/* Right section: System Status & Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Connection status badge */}
            <div className="min-h-11 px-3 rounded-xl border border-border/80 bg-card/60 flex items-center gap-2 text-xs font-mono backdrop-blur-sm">
              {isConnected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {t("receiverConnected")}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />
                </>
              ) : isConnecting ? (
                <>
                  <Radio className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-spin" />
                  <span className="hidden sm:inline text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                    {t("connecting")}
                  </span>
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="hidden sm:inline text-[11px] text-muted-foreground font-semibold">
                    {t("inactive")}
                  </span>
                </>
              )}
            </div>

            {/* Master Pause Button */}
            {onToggleMasterPause && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={isMasterPaused ? t("resumeGame") : t("pauseGame")}
                    aria-pressed={isMasterPaused}
                    onClick={onToggleMasterPause}
                    className={`font-mono gap-1.5 transition-all ${isMasterPaused
                        ? "bg-amber-500/15 dark:bg-amber-500/20 border-amber-500/70 text-amber-800 dark:text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.35)] hover:bg-amber-500/25 dark:hover:bg-amber-500/30 hover:text-amber-900 dark:hover:text-amber-200"
                        : "bg-card/60 border-border/80 text-foreground hover:text-amber-600 dark:hover:text-amber-400"
                      }`}
                  >
                    {isMasterPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 fill-amber-600 dark:fill-amber-400 animate-pulse" />
                        <span className="hidden md:inline text-[11px] font-sans font-bold text-amber-800 dark:text-amber-300">
                          {t("resumeGame")}
                        </span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span className="hidden md:inline text-[11px] font-sans font-medium">
                          {t("pauseGame")}
                        </span>
                      </>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {isMasterPaused ? `${t("resumeGame")} (Space)` : `${t("pauseGame")} (Space)`}
                </TooltipContent>
              </Tooltip>
            )}

            {/* Test Mode toggle button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={t("testMode")}
                  aria-pressed={isTestMode}
                  onClick={() => onToggleTestMode(!isTestMode)}
                  className={`font-mono gap-1.5 ${isTestMode
                      ? "bg-purple-500/15 dark:bg-purple-500/20 border-purple-500/60 text-purple-700 dark:text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.25)] hover:bg-purple-500/25 dark:hover:bg-purple-500/30 hover:text-purple-800 dark:hover:text-purple-200"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <FlaskConical className={`w-3.5 h-3.5 ${isTestMode ? "text-purple-600 dark:text-purple-400 animate-bounce" : "text-muted-foreground"}`} />
                  <span className="hidden md:inline text-[11px] font-sans font-medium">
                    {t("testMode")}
                  </span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("testModeDesc")}
              </TooltipContent>
            </Tooltip>

            {/* Language switcher */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={t("switchLanguage")}
                  onClick={() =>
                    setLanguage(language === LanguageCode.En ? LanguageCode.Ru : LanguageCode.En)
                  }
                  className="font-mono gap-1.5 text-foreground"
                >
                  <Languages className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span className="font-bold text-[11px] uppercase">{language}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("switchLanguage")}
              </TooltipContent>
            </Tooltip>

            {/* Theme switcher */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={themeToggleLabel}
                  onClick={toggleTheme}
                  className="min-h-11 min-w-11 bg-card/60 border-border/80 text-foreground"
                >
                  {theme === ThemeMode.Dark ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-600" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {themeToggleLabel}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>
    </TooltipProvider>
  );
}
