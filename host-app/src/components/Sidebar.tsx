import { Console } from "./Console";
import { SidebarHeader } from "./Sidebar/sidebar-header";
import { SidebarPortSection } from "./Sidebar/sidebar-port-section";
import { SidebarInfoSection } from "./Sidebar/sidebar-info-section";
import { Language } from "../hooks/useI18n";

interface SidebarProps {
  ports: string[];
  selectedPort: string;
  setSelectedPort: (port: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  toggleConnection: () => void;
  scanPorts: () => void;
  logs: string[];
  lastPingTime: number | null;
  showRawLogs: boolean;
  setShowRawLogs: (val: boolean) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: any) => string;
  isTestMode: boolean;
  setIsTestMode: (val: boolean) => void;
}

export function Sidebar({
  ports,
  selectedPort,
  setSelectedPort,
  isConnected,
  isConnecting,
  toggleConnection,
  scanPorts,
  logs,
  lastPingTime,
  showRawLogs,
  setShowRawLogs,
  language,
  setLanguage,
  t,
  isTestMode,
  setIsTestMode,
}: SidebarProps) {
  return (
    <aside className="w-80 glass flex flex-col justify-between border-r border-zinc-800/80">
      <div className="p-5 flex flex-col gap-5 overflow-y-auto">
        <SidebarHeader language={language} setLanguage={setLanguage} t={t} />

        <hr className="border-zinc-800" />

        <SidebarPortSection
          ports={ports}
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

        <SidebarInfoSection t={t} />
      </div>

      <Console logs={logs} showRawLogs={showRawLogs} setShowRawLogs={setShowRawLogs} t={t} />
    </aside>
  );
}
