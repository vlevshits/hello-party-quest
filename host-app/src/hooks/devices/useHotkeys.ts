import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "../infra/useAsyncAction";
import { isTauriRuntime } from "../../services/serialReceiver";

const DEFAULT_HOTKEYS: Record<number, string> = {
  1: "1",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
};

export function useHotkeys() {
  const t = useT();
  const { toast } = useToast();
  const [hotkeys, setHotkeys] = useState<Record<number, string>>(DEFAULT_HOTKEYS);

  const loadHotkeys = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const mappings: Record<number, string> = await invoke("get_hotkey_map");
      if (mappings && typeof mappings === "object") {
        setHotkeys(mappings);
      }
    } catch (e: unknown) {
      console.error("Failed to load hotkeys:", e);
    }
  }, []);

  useEffect(() => {
    loadHotkeys();
  }, [loadHotkeys]);

  const { run: saveHotkey } = useAsyncAction(
    async (boxId: number, hotkey: string) => {
      if (isTauriRuntime()) {
        await invoke("set_hotkey", { boxId, hotkey });
      }
      setHotkeys((prev) => ({ ...prev, [boxId]: hotkey }));
    },
    {
      errorMessage: "Failed to save hotkey:",
      onError: () => toast.error(t("errorSaveHotkey")),
    }
  );

  return {
    hotkeys,
    saveHotkey,
  };
}
