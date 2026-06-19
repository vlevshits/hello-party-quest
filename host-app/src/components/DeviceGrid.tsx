import { Cpu } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ButtonBox } from "../hooks/useSerialHub";

interface DeviceGridProps {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
}

export function DeviceGrid({
  boxes,
  hotkeys,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
}: DeviceGridProps) {
  return (
    <main className="flex-1 flex flex-col min-w-0 overflow-y-auto p-8">
      <header className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">
            Interactive Devices
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Configure wireless button boxes connected to the active ESP32 hub
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-400">
          <Cpu className="w-3.5 h-3.5" />
          <span>Active Nodes: {boxes.length}</span>
        </div>
      </header>

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 border border-dashed border-zinc-800/80 rounded-3xl bg-zinc-900/10 min-h-[300px] my-auto">
          <div className="w-12 h-12 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-500 shadow-inner">
            <Cpu className="w-6 h-6 animate-pulse text-zinc-400" />
          </div>
          <h3 className="text-zinc-300 font-semibold text-sm">Awaiting Device Connections</h3>
          <p className="text-zinc-500 text-[11px] mt-1.5 text-center max-w-xs leading-relaxed font-sans">
            No boxes are registered. Press any physical button box to pair and register it dynamically over the air.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {boxes.map((box) => (
            <DeviceCard
              key={box.id}
              box={box}
              hotkey={hotkeys[box.id] || ""}
              onColorChange={onColorChange}
              onToggleLock={onToggleLock}
              onSaveHotkey={onSaveHotkey}
            />
          ))}
        </div>
      )}
    </main>
  );
}
