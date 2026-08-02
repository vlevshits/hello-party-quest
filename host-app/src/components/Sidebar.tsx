import { SidebarHeader } from "./Sidebar/sidebar-header";
import { SidebarPortSection } from "./Sidebar/sidebar-port-section";
import { SidebarStandbySection } from "./Sidebar/sidebar-standby-section";
import { SidebarNamingSection } from "./Sidebar/sidebar-naming-section";
import { Language } from "../hooks/useI18n";
import { ButtonBox } from "../modes/types";
import { NamingMode } from "../types/enums";
import { ConnectionMode, BleDeviceInfo } from "../services/serialReceiver";

interface SidebarProps {
  connectionMode: ConnectionMode;
  setConnectionMode: (mode: ConnectionMode) => void;
  ports: string[];
  bleDevices: BleDeviceInfo[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime?: number | null;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: any) => string;
  isTestMode: boolean;
  setIsTestMode: (val: boolean) => void;
  boxes?: ButtonBox[];
  onTurnOffAll?: () => void;
  onApplyPalette?: (colors: string[]) => void;
  namingMode?: NamingMode;
  onNamingModeChange?: (mode: NamingMode) => void;
  onRegenerateNames?: () => void;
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
  toggleConnection,
  scanPorts,
  lastPingTime = null,
  language,
  setLanguage,
  t,
  isTestMode,
  setIsTestMode,
  boxes = [],
  onTurnOffAll = () => {},
  onApplyPalette = () => {},
  namingMode = NamingMode.Team,
  onNamingModeChange = () => {},
  onRegenerateNames = () => {},
}: SidebarProps) {
  return (
    <aside className="w-80 h-full flex flex-col shrink-0 border-r border-zinc-800/80 glass overflow-y-auto p-5 gap-5 custom-scrollbar">
      <SidebarHeader language={language} setLanguage={setLanguage} t={t} />

      <hr className="border-zinc-800" />

      <SidebarPortSection
        connectionMode={connectionMode}
        setConnectionMode={setConnectionMode}
        ports={ports}
        bleDevices={bleDevices}
        selectedPort={selectedPort}
        setSelectedPort={setSelectedPort}
        isConnected={isConnected}
        isConnecting={isConnecting}
        toggleConnection={toggleConnection}
        scanPorts={scanPorts}
        lastPingTime={lastPingTime}
        language={language}
        t={t}
        isTestMode={isTestMode}
        setIsTestMode={setIsTestMode}
      />

      <hr className="border-zinc-800" />

      <SidebarNamingSection
        namingMode={namingMode}
        onNamingModeChange={onNamingModeChange}
        onRegenerateNames={onRegenerateNames}
        hasBoxes={boxes.length > 0}
        t={t}
      />

      <hr className="border-zinc-800" />

      <SidebarStandbySection
        boxes={boxes}
        onTurnOffAll={onTurnOffAll}
        onApplyPalette={onApplyPalette}
        t={t}
      />
    </aside>
  );
}
