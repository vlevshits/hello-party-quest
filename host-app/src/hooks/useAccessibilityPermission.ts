import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../services/serialReceiver";

export function useAccessibilityPermission() {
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

  const openAccessibilitySettings = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("open_accessibility_settings");
    } catch (e) {
      console.error("Failed to open accessibility settings:", e);
    }
  }, []);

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
