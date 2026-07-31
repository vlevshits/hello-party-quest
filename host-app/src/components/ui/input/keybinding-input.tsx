import React, { useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "../../../lib/utils";

export interface KeybindingInputProps {
  value: string;
  onSave: (hotkey: string) => void;
  placeholder?: string;
  saveText?: string;
  cancelText?: string;
  recordText?: string;
  className?: string;
}

export function KeybindingInput({
  value,
  onSave,
  placeholder = "Press key...",
  saveText = "Save",
  cancelText = "Cancel",
  recordText = "Record",
  className,
}: KeybindingInputProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBuffer, setRecordingBuffer] = useState("");

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.preventDefault();

    if (e.key === "Escape") {
      handleCancel();
      return;
    }

    if (e.key === "Enter" && recordingBuffer) {
      handleSave();
      return;
    }

    const parts: string[] = [];
    if (e.metaKey) parts.push("Cmd");
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    const key = e.key;
    if (key !== "Meta" && key !== "Control" && key !== "Alt" && key !== "Shift") {
      parts.push(key.toUpperCase());
    }

    setRecordingBuffer(parts.join("+"));
  };

  const handleSave = () => {
    if (recordingBuffer) {
      onSave(recordingBuffer);
    }
    setIsRecording(false);
  };

  const handleCancel = () => {
    setRecordingBuffer("");
    setIsRecording(false);
  };

  if (isRecording) {
    return (
      <div className={cn("flex items-center gap-1", className)}>
        <input
          type="text"
          placeholder={placeholder}
          onKeyDown={handleKeyDown}
          value={recordingBuffer}
          readOnly
          autoFocus
          className="bg-zinc-950 border border-sky-500 rounded-lg p-1 text-[11px] w-24 text-center font-mono text-sky-400 focus:outline-none shadow-inner"
        />
        <button
          type="button"
          onClick={handleSave}
          title={saveText}
          className="w-7 h-7 shrink-0 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/40 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleCancel}
          title={cancelText}
          className="w-7 h-7 shrink-0 rounded-lg bg-zinc-800 hover:bg-zinc-700/80 text-zinc-400 hover:text-zinc-200 border border-zinc-700 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setIsRecording(true);
        setRecordingBuffer(value || "");
      }}
      className={cn(
        "bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 border border-zinc-700 rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer",
        className
      )}
    >
      {value || recordText}
    </button>
  );
}
