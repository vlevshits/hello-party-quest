import { useState } from "react";
import { Cpu, RotateCcw, MousePointerClick } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { GameStateSync, ButtonBox, OperatingMode, RoundStatus } from "../modes/types";
import { Grid } from "./ui/layout/grid";
import { EmptyState } from "./ui/layout/empty-state";
import { Button } from "./ui/button/button";

interface DeviceGridProps {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  onRenameBox?: (boxId: number, newName: string) => void;
  unregisterDevice: (boxId: number) => void;
  onResetAllDevices?: () => void;
  t: (key: any) => string;
  language: "en" | "ru";
  
  mode: OperatingMode;
  handleModeChange: (mode: OperatingMode) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
  boxColors?: Record<number, string>;
  roundResult?: any;
  moleBoxId?: number | null;
  targetBoxId?: number | null;
  hotBoxId?: number | null;
  isTestMode?: boolean;
  onEmulateClick?: (boxId: number) => void;
}

export function DeviceGrid({
  boxes,
  hotkeys,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  onRenameBox,
  unregisterDevice,
  onResetAllDevices,
  t,
  language,
  mode,
  handleModeChange,
  onGameStateChange,
  roundStatus = RoundStatus.Active,
  winnerId = null,
  timers = {},
  boxColors = {},
  roundResult = null,
  moleBoxId = null,
  targetBoxId = null,
  hotBoxId = null,
  isTestMode = false,
  onEmulateClick,
}: DeviceGridProps) {
  const [isGameActive, setIsGameActive] = useState<boolean>(false);

  const onModeChange = (newMode: OperatingMode) => {
    setIsGameActive(false);
    handleModeChange(newMode);
  };

  return (
    <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto p-6 md:p-8 custom-scrollbar">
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

        <div className="flex items-center gap-2.5">
          <div className="h-9 px-3.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 backdrop-blur-md flex items-center gap-2 text-xs font-mono text-zinc-300 select-none">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-bold text-[11px] uppercase tracking-wider text-zinc-400">{t("activeNodes")}</span>
            <span className="font-bold text-zinc-100 bg-zinc-800 px-1.5 py-0.5 rounded-md text-[11px]">{boxes.length}</span>
          </div>

          {onResetAllDevices && boxes.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={onResetAllDevices}
              className="h-9 px-3.5 text-xs text-zinc-400 hover:text-red-400 hover:border-red-500/50 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              {t("resetDevices")}
            </Button>
          )}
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
        onGameStateChange={onGameStateChange}
      />

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <div className="flex flex-col items-center gap-4">
          <EmptyState
            icon={<Cpu className="w-6 h-6 animate-pulse text-zinc-400" />}
            title={t("awaitingConnections")}
            description={t("noBoxesRegistered")}
          />
          {isTestMode && (
            <Button
              variant="secondary"
              onClick={() => onEmulateClick && onEmulateClick(1)}
              className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
            >
              <MousePointerClick className="w-4 h-4 text-amber-400 mr-2" />
              {t("emulateClick")} ({t("buttonBoxPrefix")} 1)
            </Button>
          )}
        </div>
      ) : (
        <Grid cols={3}>
          {boxes.map((box, index) => (
            <DeviceCard
              key={box.id}
              box={box}
              ordinal={index + 1}
              hotkey={hotkeys[box.id] || ""}
              onColorChange={onColorChange}
              onToggleLock={onToggleLock}
              onSaveHotkey={onSaveHotkey}
              onRenameBox={onRenameBox}
              t={t}
              language={language}
              mode={mode}
              roundStatus={roundStatus}
              winnerId={winnerId}
              roundResult={roundResult}
              timerValue={timers[box.id] || 0}
              onUnregister={unregisterDevice}
              isTestMode={isTestMode}
              onEmulateClick={onEmulateClick}
              assignedColor={boxColors[box.id]}
              moleBoxId={moleBoxId}
              targetBoxId={targetBoxId}
              hotBoxId={hotBoxId}
            />
          ))}
        </Grid>
      )}
    </main>
  );
}
