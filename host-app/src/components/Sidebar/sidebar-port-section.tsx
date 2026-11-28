import { RefreshCw, Unlink, Link, Tv, Bluetooth, Cpu } from "lucide-react";
import { Button, Tabs, TabsList, TabsTrigger, StatusBadge, Select } from "@/components/ui";
import { ProjectorZoomControl } from "../ProjectorView/projector-zoom-control";
import { useT } from "../../contexts/I18nContext";
import { useConnectionActions, useConnectionState } from "../../contexts/ConnectionContext";
import { usePlatform } from "../../hooks/infra/usePlatform";
import { useExternalDisplay } from "../../hooks/infra/useExternalDisplay";
import { useNow } from "../../hooks/infra/useNow";
import { ConnectionMode } from "../../services/serialReceiver";

export function SidebarPortSection() {
  const t = useT();
  const {
    connectionMode,
    ports,
    bleDevices,
    selectedPort,
    isConnected,
    isConnecting,
    isScanning,
    lastPingTime,
  } = useConnectionState();
  const {
    setConnectionMode,
    setSelectedPort,
    toggleConnection,
    scanPorts,
  } = useConnectionActions();
  const { isIos } = usePlatform();
  const { hasExternalDisplay, openProjector } = useExternalDisplay();
  const now = useNow(1000, lastPingTime !== null);
  const secondsSinceLastPing =
    lastPingTime !== null ? Math.max(0, Math.round((now - lastPingTime) / 1000)) : null;

  const getBadgeLabel = () => {
    if (!isConnected) return t("inactive");
    const base = `${t("receiverConnected")} (${connectionMode === ConnectionMode.Ble ? "BLE" : "USB"})`;
    if (secondsSinceLastPing !== null) {
      return (
        <div className="flex flex-col items-center leading-tight py-0.5">
          <span>{base}</span>
          <span className="text-[9.5px] opacity-75 font-mono normal-case tracking-normal font-normal mt-0.5">
            {secondsSinceLastPing}
            {t("secondsAgo")}
          </span>
        </div>
      );
    }
    return base;
  };

  const selectOptions =
    connectionMode === ConnectionMode.Ble
      ? bleDevices.length === 0
        ? [{ value: "", label: t("noBleDevicesFound") }]
        : bleDevices.map((d) => ({
          value: d.id,
          label: `${d.name} ${d.rssi ? `(${d.rssi} dBm)` : ""}`,
        }))
      : ports.length === 0
        ? [{ value: "", label: t("noPortsFound") }]
        : ports.map((p) => ({ value: p, label: p }));

  return (
    <div className="flex flex-col gap-2.5">
      {/* Mode Selector Tabs (USB Serial vs Bluetooth LE) - Hidden on iOS/iPadOS */}
      {!isIos && (
        <Tabs
          value={connectionMode}
          onValueChange={(val) => setConnectionMode(val as ConnectionMode)}
          className="w-full"
        >
          <TabsList className="w-full grid grid-cols-2 p-1 h-auto">
            <TabsTrigger
              value={ConnectionMode.Serial}
              disabled={isConnected}
              className="min-h-11 gap-1.5 text-xs data-[state=active]:text-sky-700 dark:data-[state=active]:text-sky-400"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{t("usbSerial")}</span>
            </TabsTrigger>
            <TabsTrigger
              value={ConnectionMode.Ble}
              disabled={isConnected}
              className="min-h-11 gap-1.5 text-xs data-[state=active]:text-blue-600 dark:data-[state=active]:text-blue-400"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>{t("bluetoothLe")}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {connectionMode === ConnectionMode.Ble ? t("bleReceiverDevice") : t("usbReceiverPort")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={scanPorts}
          disabled={isConnecting || isConnected || isScanning}
          className="text-muted-foreground hover:text-foreground"
          title={connectionMode === ConnectionMode.Ble ? t("scanBleDevices") : t("rescanUsbPorts")}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <Select
        value={selectedPort}
        onChange={(e) => setSelectedPort(e.target.value)}
        disabled={isConnected || isConnecting}
        aria-label={connectionMode === ConnectionMode.Ble ? t("bleReceiverDevice") : t("usbReceiverPort")}
        options={selectOptions}
        className="bg-muted/40 border-border/80 text-foreground focus:border-sky-500/60 focus:ring-sky-500/40"
      />

      <Button
        variant={isConnected ? "destructive" : "default"}
        onClick={toggleConnection}
        disabled={isConnecting}
        className="w-full gap-2"
      >
        {isConnected ? (
          <>
            <Unlink className="w-3.5 h-3.5" /> {t("disconnectDongle")}
          </>
        ) : (
          <>
            {connectionMode === ConnectionMode.Ble ? (
              <Bluetooth className="w-3.5 h-3.5" />
            ) : (
              <Link className="w-3.5 h-3.5" />
            )}
            {isConnecting ? t("connecting") : t("connectReceiver")}
          </>
        )}
      </Button>

      {/* Connection status badge */}
      <div className="flex items-center mt-1">
        <StatusBadge
          variant={isConnected ? "success" : "neutral"}
          pulse={isConnected}
          label={getBadgeLabel()}
          className="w-full justify-center py-1.5 rounded-xl text-[10px]"
        />
      </div>

      {/* Projector Window / External Display Launcher */}
      <div className="flex flex-col gap-2 mt-2 pt-3 border-t border-border/60">
        {isIos && (
          <StatusBadge
            variant={hasExternalDisplay ? "success" : "neutral"}
            pulse={hasExternalDisplay}
            label={
              hasExternalDisplay
                ? t("externalDisplayConnected")
                : t("externalDisplayDisconnected")
            }
            className="w-full justify-center py-1.5 rounded-xl text-[10px]"
          />
        )}

        {!isIos && (
          <Button
            variant="secondary"
            onClick={openProjector}
            className="w-full whitespace-nowrap gap-2 bg-card/60 border border-border/80 hover:text-sky-700 dark:hover:text-sky-300 rounded-xl"
          >
            <Tv className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
            {t("openProjector")}
          </Button>
        )}

        {isIos && !hasExternalDisplay && (
          <span className="text-[9.5px] text-muted-foreground text-center font-mono leading-tight px-1">
            {t("externalDisplayRequired")}
          </span>
        )}

        <ProjectorZoomControl compact />
      </div>
    </div>
  );
}
