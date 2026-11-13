import { Users, SlidersHorizontal } from "lucide-react";
import { SidebarActionButton } from "@/components/ui";
import { SidebarPortSection } from "./Sidebar/sidebar-port-section";
import { Language, TranslateFn } from "../hooks/useI18n";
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
  t: TranslateFn;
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
  onOpenTeamManager = () => { },
  onOpenGeneralSettings = () => { },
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
            <SidebarActionButton
              icon={<Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
              label={t("teamsTitle")}
              onClick={onOpenTeamManager}
              hoverTone="sky"
            />
          )}

          <SidebarActionButton
            icon={<SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            label={t("appearanceSettingsTitle")}
            onClick={onOpenGeneralSettings}
            hoverTone="amber"
          />
        </div>
      </div>
    </aside>
  );
}


