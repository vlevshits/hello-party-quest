import { Sliders, Keyboard } from "lucide-react";
import { ColorPicker, KeybindingInput } from "@/components/ui";
import { useT } from "../../contexts/I18nContext";

interface DeviceCardConfigProps {
  boxId: number;
  color: string;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
}

export function DeviceCardConfig({
  boxId,
  color,
  hotkey,
  onColorChange,
  onSaveHotkey,
}: DeviceCardConfigProps) {
  const t = useT();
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
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-zinc-400 flex items-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5 text-sky-400" /> {t("macroAction")}
        </span>
        <KeybindingInput
          value={hotkey}
          onSave={(hk) => onSaveHotkey(boxId, hk)}
          placeholder={t("pressHotkey")}
          saveText={t("save")}
          cancelText={t("cancel")}
          recordText={t("recordKey")}
          clearText={t("clearHotkey")}
        />
      </div>
    </div>
  );
}
