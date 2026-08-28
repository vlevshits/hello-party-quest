import { Users, SlidersHorizontal, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarPortSection } from "./Sidebar/sidebar-port-section";
import { Language } from "../hooks/useI18n";
import { ConnectionMode, BleDeviceInfo } from "../services/serialReceiver";
import { TeamManagerHook } from "../hooks/useTeamManager";

interface SidebarProps {
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  ports: string[];
  bleDevices: BleDeviceInfo[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  isScanning?: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime?: number | null;
  language: Language;
  t: (key: any) => string;
  teamManager?: TeamManagerHook;
  onOpenTeamManager?: () => void;
  onOpenGeneralSettings?: () => void;
}

export function Sidebar({
  connectionMode,
  setConnectionMode,
  ports,
  bleDevices,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  isScanning = false,
  toggleConnection,
  scanPorts,
  lastPingTime = null,
  language,
  t,
  teamManager,
  onOpenTeamManager = () => {},
  onOpenGeneralSettings = () => {},
}: SidebarProps) {
  return (
    <aside className="w-80 h-full flex flex-col shrink-0 border-r border-zinc-800/80 glass overflow-y-auto p-5 pb-24 gap-5 custom-scrollbar transition-all duration-300">
      <SidebarPortSection
        connectionMode={connectionMode}
        setConnectionMode={setConnectionMode}
        ports={ports}
        bleDevices={bleDevices}
        selectedPort={selectedPort}
        setSelectedPort={setSelectedPort}
        isConnected={isConnected}
        isConnecting={isConnecting}
        isScanning={isScanning}
        toggleConnection={toggleConnection}
        scanPorts={scanPorts}
        lastPingTime={lastPingTime}
        language={language}
        t={t}
      />

      <hr className="border-zinc-800/80" />

      {/* Settings & Quick Actions Section */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("settings")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {teamManager && (
            <Button
              type="button"
              variant="secondary"
              onClick={onOpenTeamManager}
              className="w-full justify-between text-xs font-semibold gap-2 bg-card/60 border border-border/80 hover:text-sky-300 rounded-xl h-9 px-3 group"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">{t("teamsTitle")}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 group-hover:translate-x-0.5 transition-all shrink-0" />
            </Button>
          )}

          <Button
            type="button"
            variant="secondary"
            onClick={onOpenGeneralSettings}
            className="w-full justify-between text-xs font-semibold gap-2 bg-card/60 border border-border/80 hover:text-amber-300 rounded-xl h-9 px-3 group"
          >
            <span className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{t("appearanceSettingsTitle")}</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 group-hover:translate-x-0.5 transition-all shrink-0" />
          </Button>
        </div>
      </div>
    </aside>
  );
}


