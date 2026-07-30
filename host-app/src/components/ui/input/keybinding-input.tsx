import React, { useState } from "react";
import { cn } from "../../../lib/utils";
import { Button } from "../button/button";

export interface KeybindingInputProps {
  value: string;
  onSave: (hotkey: string) => void;
  placeholder?: string;
  saveText?: string;
  recordText?: string;
  className?: string;
}

export function KeybindingInput({
  value,
  onSave,
  placeholder = "Press key...",
  saveText = "Save",
  recordText = "Record",
  className,
}: KeybindingInputProps) {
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

  if (isRecording) {
    return (
      <div className={cn("flex items-center gap-1.5", className)}>
        <input
          type="text"
          placeholder={placeholder}
          onKeyDown={handleKeyDown}
          value={recordingBuffer}
          readOnly
          autoFocus
          className="bg-zinc-950 border border-sky-500 rounded-lg p-1.5 text-[11px] w-28 text-center font-mono text-sky-400 focus:outline-none shadow-inner"
        />
        <Button variant="primary" size="xs" onClick={handleSave}>
          {saveText}
        </Button>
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
