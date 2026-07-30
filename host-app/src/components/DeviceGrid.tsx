import { useState } from "react";
import { Cpu, RotateCcw } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { ButtonBox, OperatingMode, RoundStatus } from "../modes/types";
import { Grid } from "./ui/layout/grid";
import { EmptyState } from "./ui/layout/empty-state";
import { StatusBadge } from "./ui/display/status-badge";
import { Button } from "./ui/button/button";

interface DeviceGridProps {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  unregisterDevice: (boxId: number) => void;
  onResetAllDevices?: () => void;
  t: (key: any) => string;
  language: "en" | "ru";
  
  mode: OperatingMode;
  handleModeChange: (mode: OperatingMode) => void;
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
}

export function DeviceGrid({
  boxes,
  hotkeys,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  unregisterDevice,
  onResetAllDevices,
  t,
  language,
  mode,
  handleModeChange,
  roundStatus = RoundStatus.Active,
  winnerId = null,
  timers = {}
}: DeviceGridProps) {
  const [isGameActive, setIsGameActive] = useState<boolean>(false);

  const onModeChange = (newMode: OperatingMode) => {
    setIsGameActive(false);
    handleModeChange(newMode);
  };

  return (
    <main className="flex-1 flex flex-col min-w-0 overflow-y-auto p-8 max-h-[100dvh]">
      {/* Header */}
      <header className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">
            {t("interactiveDevices")}
          </h2>
          <p className="text-xs text-zinc-500 mt-1 font-sans">
            {t("subHeader")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onResetAllDevices && boxes.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={onResetAllDevices}
              className="text-xs text-zinc-400 hover:text-red-400 hover:border-red-500/50"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Reset Devices
            </Button>
          )}

          <StatusBadge
            variant="neutral"
            icon={<Cpu className="w-3.5 h-3.5" />}
            label={`${t("activeNodes")}${boxes.length}`}
          />
        </div>
      </header>

      {/* Mode Selector */}
      <ModeSelector
        mode={mode}
        handleModeChange={onModeChange}
        isGameActive={isGameActive}
        t={t}
      />

      {/* Round Control Center */}
      <RoundControlCenter
        mode={mode}
        boxes={boxes}
        t={t}
        language={language}
        onRoundActiveChange={setIsGameActive}
      />

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <EmptyState
          icon={<Cpu className="w-6 h-6 animate-pulse text-zinc-400" />}
          title={t("awaitingConnections")}
          description={t("noBoxesRegistered")}
        />
      ) : (
        <Grid cols={3}>
          {boxes.map((box) => (
            <DeviceCard
              key={box.id}
              box={box}
              hotkey={hotkeys[box.id] || ""}
              onColorChange={onColorChange}
              onToggleLock={onToggleLock}
              onSaveHotkey={onSaveHotkey}
              t={t}
              mode={mode}
              roundStatus={roundStatus}
              winnerId={winnerId}
              timerValue={timers[box.id] || 0}
              onUnregister={unregisterDevice}
            />
          ))}
        </Grid>
      )}
    </main>
  );
}
