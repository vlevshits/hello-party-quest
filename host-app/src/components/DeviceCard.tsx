import { useState } from "react";
import { Lock, Unlock, Sliders, Keyboard, Trash2, Timer, Check, X } from "lucide-react";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";

interface DeviceCardProps {
  box: ButtonBox;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  t: (key: any) => string;
  mode: OperatingMode;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timerValue: number;
  onUnregister: (boxId: number) => void;
}

export function DeviceCard({
  box,
  hotkey,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  t,
  mode,
  roundStatus,
  winnerId,
  timerValue,
  onUnregister,
}: DeviceCardProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBuffer, setRecordingBuffer] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);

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

  const displayName = 
    box.id === 1 && box.name === "Default Box 1" 
      ? t("defaultBoxName") 
      : `${t("buttonBoxPrefix")} ${box.id}`;

  const isWinner = (
    (mode === OperatingMode.FirstWin && roundStatus === RoundStatus.Checking && box.id === winnerId) ||
    (mode === OperatingMode.ColorMatch && roundStatus === RoundStatus.Finished && box.id === winnerId)
  );
  const isFailed = mode === OperatingMode.ColorMatch && box.lastEvent === "FAILED";
  const isLocked = box.isLocked;
  const isSuccess = box.lastEvent === "SUCCESS";

  let cardStyles = "bg-zinc-900/30 backdrop-blur-md rounded-2xl border p-5 flex flex-col justify-between gap-5 transition-all duration-300 hover:scale-[1.01] ";

  if (isWinner) {
    cardStyles += "border-amber-500/90 ring-1 ring-amber-500/30 shadow-[0_0_25px_rgba(245,158,11,0.25)] bg-amber-950/10 hover:border-amber-400";
  } else if (isSuccess) {
    cardStyles += "border-emerald-500/90 ring-1 ring-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.25)] bg-emerald-950/10 hover:border-emerald-400";
  } else if (isFailed) {
    cardStyles += "border-red-500/90 ring-1 ring-red-500/30 shadow-[0_0_25px_rgba(239,68,68,0.25)] bg-red-950/10 hover:border-red-450";
  } else if (isLocked) {
    cardStyles += "border-red-950/40 opacity-50 bg-zinc-950/10 scale-[0.98]";
  } else {
    cardStyles += "border-zinc-800/80 hover:border-zinc-700 hover:shadow-xl hover:shadow-black/25";
  }

  return (
    <div id={`box-card-${box.id}`} className={cardStyles}>
      {/* Card Header */}
      <div className="flex justify-between items-start w-full">
        <div className="flex flex-col gap-1 flex-1 min-w-0 pr-2">
          <h3 className="font-semibold text-zinc-200 text-sm truncate" title={displayName}>
            {displayName}
          </h3>
          <span className="font-mono text-[10px] text-zinc-500">
            {t("boxHardwareId")}{box.id}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Winner status badge */}
          {isWinner && (
            <span className="bg-amber-500/15 text-amber-400 text-[9px] font-bold px-2 py-0.5 rounded-full border border-amber-500/30 tracking-wider uppercase animate-pulse">
              {t("winnerLabel")}
            </span>
          )}

          {/* Success status badge */}
          {isSuccess && (
            <span className="bg-emerald-500/15 text-emerald-400 text-[9px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 tracking-wider uppercase">
              {t("statusSuccess")}
            </span>
          )}

          {/* Trash/delete action to unregister */}
          {showConfirm ? (
            <div className="flex items-center gap-1 bg-red-950/30 border border-red-900/40 rounded-xl p-1 animate-in fade-in duration-200">
              <button
                onClick={() => {
                  onUnregister(box.id);
                  setShowConfirm(false);
                }}
                className="p-1 rounded-lg bg-red-600 hover:bg-red-500 hover:scale-[1.05] active:scale-[0.95] text-white transition-all cursor-pointer flex items-center justify-center"
                title="Confirm"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                onClick={() => setShowConfirm(false)}
                className="p-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 hover:scale-[1.05] active:scale-[0.95] text-zinc-300 transition-all cursor-pointer flex items-center justify-center"
                title="Cancel"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowConfirm(true)}
              className="p-1 rounded hover:bg-red-950/40 hover:text-red-400 text-zinc-500 hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
              title={t("deleteDevice")}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Status Info */}
      <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex flex-col gap-2 text-xs">
        <div className="flex justify-between items-center gap-2">
          <span className="text-zinc-500 whitespace-nowrap">{t("lockStatus")}</span>
          <span
            className={`font-semibold flex items-center gap-1 ${
              isLocked ? "text-red-400" : "text-emerald-400"
            }`}
          >
            {isLocked ? (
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
        <div className="flex justify-between items-center gap-2">
          <span className="text-zinc-500 whitespace-nowrap">{t("lastBroadcast")}</span>
          <span className="font-mono text-[10px] text-zinc-300 truncate" title={box.lastEvent}>
            {box.lastEvent === "IDLE" ? t("statusIdle") : 
             box.lastEvent === "PRESSED" ? t("statusPressed") : 
             box.lastEvent === "LOCKED" ? t("statusLocked") : 
             box.lastEvent === "SUCCESS" ? t("statusSuccess") : 
             box.lastEvent} {box.lastEventTime ? `(${box.lastEventTime})` : ""}
          </span>
        </div>
      </div>

      {/* Timer Readout (Buzzer Duel and Press All modes only) */}
      {mode !== OperatingMode.Simple && (
        <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-505 text-zinc-500 flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-sky-400" />
            {t("activeTime")}
          </span>
          <span className={`font-mono font-bold text-sm tracking-wider ${
            isWinner ? "text-amber-400 text-base" : isSuccess ? "text-emerald-400" : isLocked ? "text-zinc-500" : "text-sky-400"
          }`}>
            {(timerValue / 1000).toFixed(2)}s
          </span>
        </div>
      )}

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
              className="w-7 h-7 bg-transparent border-0 rounded cursor-pointer transition-transform duration-200 hover:scale-[1.1] [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-zinc-800"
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
                className="bg-sky-600 hover:bg-sky-500 text-white rounded px-2 py-1 text-[10px] font-semibold hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
              >
                {t("save")}
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setIsRecording(true);
                const defaultVal = hotkey || (box.id <= 9 ? String(box.id) : "");
                setRecordingBuffer(defaultVal);
              }}
              className="bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700 rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              {hotkey || (box.id <= 9 ? String(box.id) : t("recordKey"))}
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons - Only in Simple Mode */}
      {mode === OperatingMode.Simple && (
        <div className="flex gap-3 mt-1">
          <button
            onClick={() => onToggleLock(box.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
              isLocked
                ? "bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border-zinc-700"
                : "bg-red-950/20 hover:bg-red-950/40 text-red-400 border-red-900/60"
            }`}
          >
            {isLocked ? (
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
      )}
    </div>
  );
}
