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
  isScanning?: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  lastPingTime?: number | null;
  language: Language;
  t: (key: any) => string;
  boxes?: ButtonBox[];
  onTurnOffAll?: () => void;
  onApplyPalette?: (paletteId: string) => void;
  selectedPaletteId?: string | null;
  onSelectPalette?: (paletteId: string) => void;
  namingMode?: NamingMode;
  onNamingModeChange?: (mode: NamingMode) => void;
  onRegenerateNames?: () => void;
  projectorZoom?: number;
  onProjectorZoomChange?: (zoom: number) => void;
  projectorTitle?: string;
  onProjectorTitleChange?: (title: string) => void;
  projectorBgImage?: string | null;
  onProjectorBgImageChange?: (bg: string | null) => void;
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
  boxes = [],
  onTurnOffAll = () => {},
  onApplyPalette = () => {},
  selectedPaletteId = "neon",
  onSelectPalette,
  namingMode = NamingMode.Team,
  onNamingModeChange = () => {},
  onRegenerateNames = () => {},
  projectorZoom = 2,
  onProjectorZoomChange = () => {},
  projectorTitle = "QUEST SPECTATOR",
  onProjectorTitleChange = () => {},
  projectorBgImage = null,
  onProjectorBgImageChange = () => {},
}: SidebarProps) {
  return (
    <aside className="w-80 h-full flex flex-col shrink-0 border-r border-zinc-800/80 glass overflow-y-auto p-5 gap-5 custom-scrollbar transition-all duration-300">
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
        projectorZoom={projectorZoom}
        onProjectorZoomChange={onProjectorZoomChange}
        projectorTitle={projectorTitle}
        onProjectorTitleChange={onProjectorTitleChange}
        projectorBgImage={projectorBgImage}
        onProjectorBgImageChange={onProjectorBgImageChange}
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
        selectedPaletteId={selectedPaletteId}
        onSelectPalette={onSelectPalette || onApplyPalette}
        onApplyPalette={onApplyPalette}
        t={t}
      />
    </aside>
  );
}
