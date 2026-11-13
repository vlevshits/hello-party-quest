import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { isTauriRuntime } from "../services/serialReceiver";
import { useAsyncAction } from "./infra/useAsyncAction";

export function useAccessibilityPermission() {
  const t = useT();
  const { toast } = useToast();
  const [hasAccessibilityPermission, setHasAccessibilityPermission] = useState<boolean | null>(null);

  const checkAccessibilityPermission = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const trusted: boolean = await invoke("has_accessibility_permission");
      setHasAccessibilityPermission(trusted);
    } catch (e) {
      console.error("Failed to check accessibility permission:", e);
    }
  }, []);

  const { run: openAccessibilitySettings } = useAsyncAction(
    async () => {
      if (!isTauriRuntime()) return;
      await invoke("open_accessibility_settings");
    },
    {
      errorMessage: "Failed to open accessibility settings:",
      onError: () => toast.error(t("errorOpenSettings")),
    }
  );

  useEffect(() => {
    if (!isTauriRuntime()) return;
    checkAccessibilityPermission();
    const interval = setInterval(() => {
      checkAccessibilityPermission();
    }, 3000);

    return () => clearInterval(interval);
  }, [checkAccessibilityPermission]);

  return {
    hasAccessibilityPermission,
    checkAccessibilityPermission,
    openAccessibilitySettings,
  };
}
