import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useAccessibilityPermission } from "../useAccessibilityPermission";
import { isTauriRuntime } from "../../services/serialReceiver";
import { OperatingMode } from "../../modes/types";

interface UseMacroGateOptions {
  mode: OperatingMode;
  isMasterPaused: boolean;
  buzzToAssignTeamId: string | null;
}

export function useMacroGate({
  mode,
  isMasterPaused,
  buzzToAssignTeamId,
}: UseMacroGateOptions) {
  const {
    hasAccessibilityPermission,
    checkAccessibilityPermission,
    openAccessibilitySettings,
  } = useAccessibilityPermission();

  // Gate OS-level keyboard macros strictly to Simple mode when unpaused & not buzz-assigning
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const enabled =
      mode === OperatingMode.Simple &&
      !isMasterPaused &&
      !buzzToAssignTeamId;
    // best-effort: OS macro gate sync on mode/pause change
    invoke<void>("set_macros_enabled", { enabled }).catch(() => {});
  }, [mode, isMasterPaused, buzzToAssignTeamId]);

  useEffect(() => {
    return () => {
      if (isTauriRuntime()) {
        // best-effort: disable OS macros on unmount cleanup
        invoke<void>("set_macros_enabled", { enabled: false }).catch(() => {});
      }
    };
  }, []);

  return {
    hasAccessibility: hasAccessibilityPermission,
    recheckAccessibility: checkAccessibilityPermission,
    grantAccessibility: openAccessibilitySettings,
  };
}
