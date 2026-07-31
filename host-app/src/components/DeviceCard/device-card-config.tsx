import { Sliders, Keyboard } from "lucide-react";
import { ColorPicker } from "../ui/input/color-picker";
import { KeybindingInput } from "../ui/input/keybinding-input";

interface DeviceCardConfigProps {
  boxId: number;
  color: string;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  t: (key: any) => string;
}

export function DeviceCardConfig({
  boxId,
  color,
  hotkey,
  onColorChange,
  onSaveHotkey,
  t,
}: DeviceCardConfigProps) {
  return (
    <div className="flex flex-col gap-3.5 border-t border-zinc-800/80 pt-4">
      {/* Color picker */}
      <ColorPicker
        value={color}
        onChange={(hex) => onColorChange(boxId, hex)}
        label={
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Sliders className="w-3.5 h-3.5 text-sky-400" /> {t("idleColor")}
          </span>
        }
      />

      {/* Keybinding input */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-400 flex items-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5 text-sky-400" /> {t("macroAction")}
        </span>
        <KeybindingInput
          value={hotkey || (boxId <= 9 ? String(boxId) : "")}
          onSave={(hk) => onSaveHotkey(boxId, hk)}
          placeholder={t("pressHotkey")}
          saveText={t("save")}
          cancelText={t("cancel")}
          recordText={boxId <= 9 ? String(boxId) : t("recordKey")}
        />
      </div>
    </div>
  );
}
