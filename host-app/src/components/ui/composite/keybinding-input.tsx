import React, { useState } from "react";
import { Check, X, Trash2 } from "lucide-react";
import { cn } from "../../../lib/utils";

export interface KeybindingInputProps {
  value: string;
  onSave: (hotkey: string) => void;
  placeholder?: string;
  saveText?: string;
  cancelText?: string;
  recordText?: string;
  clearText?: string;
  className?: string;
}

const CANONICAL_SPECIAL_KEYS: Record<string, string> = {
  " ": "SPACE",
  Spacebar: "SPACE",
  ArrowUp: "ARROWUP",
  ArrowDown: "ARROWDOWN",
  ArrowLeft: "ARROWLEFT",
  ArrowRight: "ARROWRIGHT",
  Enter: "ENTER",
  Escape: "ESCAPE",
  Tab: "TAB",
  Backspace: "BACKSPACE",
  Delete: "DELETE",
};

function normalizeKeyToken(e: React.KeyboardEvent): string | null {
  if (e.code === "Space" || e.key === " ") {
    return "SPACE";
  }
  const key = e.key;
  if (key === "Meta" || key === "Control" || key === "Alt" || key === "Shift") {
    return null;
  }
  const keyCodeMatch = /^Key([A-Z])$/.exec(e.code);
  if (keyCodeMatch?.[1]) {
    return keyCodeMatch[1];
  }
  const digitCodeMatch = /^Digit([0-9])$/.exec(e.code);
  if (digitCodeMatch?.[1]) {
    return digitCodeMatch[1];
  }
  if (CANONICAL_SPECIAL_KEYS[key]) {
    return CANONICAL_SPECIAL_KEYS[key];
  }
  return key.toUpperCase();
}

export function KeybindingInput({
  value,
  onSave,
  placeholder,
  saveText,
  cancelText,
  recordText,
  clearText,
  className,
}: KeybindingInputProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBuffer, setRecordingBuffer] = useState("");
  const [hasCapturedKey, setHasCapturedKey] = useState(false);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.preventDefault();

    if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      handleCancel();
      return;
    }

    if (
      e.key === "Enter" &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      hasCapturedKey &&
      recordingBuffer
    ) {
      handleSave();
      return;
    }

    const parts: string[] = [];
    if (e.metaKey) parts.push("Cmd");
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    const normalizedKey = normalizeKeyToken(e);
    if (normalizedKey) {
      parts.push(normalizedKey);
      setHasCapturedKey(true);
    }

    setRecordingBuffer(parts.join("+"));
  };

  const handleSave = () => {
    if (recordingBuffer) {
      onSave(recordingBuffer);
    }
    setHasCapturedKey(false);
    setIsRecording(false);
  };

  const handleCancel = () => {
    setRecordingBuffer("");
    setHasCapturedKey(false);
    setIsRecording(false);
  };

  const handleClear = () => {
    onSave("");
    setRecordingBuffer("");
    setHasCapturedKey(false);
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
          className="bg-card border border-sky-500 rounded-xl px-2 min-h-11 text-[11px] w-28 text-center font-mono text-sky-700 dark:text-sky-400 focus:outline-none shadow-inner"
        />
        <button
          type="button"
          onClick={handleSave}
          title={saveText}
          className="min-w-11 min-h-11 shrink-0 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 dark:hover:bg-emerald-500/30 border border-emerald-500/40 flex items-center justify-center transition-all hover:scale-[1.03] active:scale-[0.97] cursor-pointer"
        >
          <Check className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleCancel}
          title={cancelText}
          className="min-w-11 min-h-11 shrink-0 rounded-xl bg-secondary hover:bg-accent text-muted-foreground hover:text-foreground border border-border flex items-center justify-center transition-all hover:scale-[1.03] active:scale-[0.97] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={() => {
          setIsRecording(true);
          setHasCapturedKey(false);
          setRecordingBuffer("");
        }}
        className="min-h-11 bg-secondary hover:bg-accent text-foreground border border-border rounded-xl px-3 font-mono text-[11px] font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      >
        {value || recordText}
      </button>
      {value && (
        <button
          type="button"
          onClick={handleClear}
          title={clearText}
          className="min-w-11 min-h-11 shrink-0 rounded-xl bg-card/80 hover:bg-red-500/15 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 border border-border hover:border-red-500/30 flex items-center justify-center transition-all cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
