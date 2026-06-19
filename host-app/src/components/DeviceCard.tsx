import { useState } from "react";
import { Lock, Unlock, Sliders, Keyboard } from "lucide-react";
import { ButtonBox } from "../hooks/useSerialHub";

interface DeviceCardProps {
  box: ButtonBox;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  t: (key: any) => string;
}

export function DeviceCard({
  box,
  hotkey,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  t,
}: DeviceCardProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBuffer, setRecordingBuffer] = useState("");

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.preventDefault();
    const parts: string[] = [];
    if (e.metaKey) parts.push("Cmd");
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    const key = e.key;
    if (
      key !== "Meta" &&
      key !== "Control" &&
      key !== "Alt" &&
      key !== "Shift"
    ) {
      parts.push(key.toUpperCase());
    }

    setRecordingBuffer(parts.join("+"));
  };

  const handleSave = () => {
    if (recordingBuffer) {
      onSaveHotkey(box.id, recordingBuffer);
    }
    setIsRecording(false);
  };

  // Determine localized display name (translates default name and dynamically prefixes others)
  const displayName = 
    box.id === 1 && box.name === "Default Box 1" 
      ? t("defaultBoxName") 
      : `${t("buttonBoxPrefix")} ${box.id}`;

  return (
    <div
      id={`box-card-${box.id}`}
      className="bg-zinc-900/40 rounded-2xl border border-zinc-850 p-5 flex flex-col justify-between gap-5 transition-all duration-300 hover:border-zinc-700/60 hover:shadow-lg hover:shadow-black/20"
    >
      {/* Card Header */}
      <div className="flex justify-between items-start">
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold text-zinc-200 text-sm">{displayName}</h3>
          <span className="font-mono text-[10px] text-zinc-500">
            {t("boxHardwareId")}{box.id}
          </span>
        </div>
      </div>

      {/* Status Info */}
      <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex flex-col gap-2 text-xs">
        <div className="flex justify-between">
          <span className="text-zinc-500">{t("lockStatus")}</span>
          <span
            className={`font-semibold flex items-center gap-1 ${
              box.isLocked ? "text-red-400" : "text-emerald-400"
            }`}
          >
            {box.isLocked ? (
              <>
                <Lock className="w-3 h-3" /> {t("locked")}
              </>
            ) : (
              <>
                <Unlock className="w-3 h-3" /> {t("enabled")}
              </>
            )}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-zinc-500">{t("lastBroadcast")}</span>
          <span className="font-mono text-[11px] text-zinc-300">
            {box.lastEvent === "IDLE" ? (box.lastEvent) : (box.lastEvent === "PRESSED" ? (t("recordKey") ? (displayName.includes("пульт") ? "НАЖАТА" : "PRESSED") : "PRESSED") : (box.lastEvent === "LOCKED" ? t("locked").toUpperCase() : box.lastEvent))} ({box.lastEventTime})
          </span>
        </div>
      </div>

      {/* Configurations Form */}
      <div className="flex flex-col gap-3.5 border-t border-zinc-800/80 pt-4">
        {/* Color Pick Control */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-400 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-sky-400" /> {t("idleColor")}
          </span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={box.color}
              onChange={(e) => onColorChange(box.id, e.target.value)}
              className="w-7 h-7 bg-transparent border-0 rounded cursor-pointer [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-zinc-800"
            />
            <span className="font-mono text-[11px] uppercase text-zinc-400">
              {box.color}
            </span>
          </div>
        </div>

        {/* Hotkey Configuration */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-400 flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5 text-sky-400" /> {t("macroAction")}
          </span>
          {isRecording ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                placeholder={t("pressHotkey")}
                onKeyDown={handleKeyDown}
                value={recordingBuffer}
                readOnly
                className="bg-zinc-950 border border-sky-500 rounded p-1 text-[11px] w-24 text-center font-mono focus:outline-none"
              />
              <button
                onClick={handleSave}
                className="bg-sky-600 hover:bg-sky-500 text-white rounded px-2 py-1 text-[10px] font-semibold cursor-pointer"
              >
                {t("save")}
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setIsRecording(true);
                setRecordingBuffer(hotkey || "");
              }}
              className="bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700 rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer"
            >
              {hotkey || t("recordKey")}
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 mt-1">
        <button
          onClick={() => onToggleLock(box.id)}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
            box.isLocked
              ? "bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border-zinc-700"
              : "bg-red-950/20 hover:bg-red-950/40 text-red-400 border-red-900/60"
          }`}
        >
          {box.isLocked ? (
            <>
              <Unlock className="w-3.5 h-3.5" /> {t("unlockBox")}
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" /> {t("lockMacro")}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
