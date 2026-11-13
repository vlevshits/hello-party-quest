import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PROJECTOR_VIEW_QUERY } from "@/constants";
import { ExternalDisplayEvent } from "@/types/enums";
import { usePlatform } from "./usePlatform";

/**
 * Tracks external display availability (AirPlay / HDMI on iPadOS, secondary
 * monitor on desktop) and provides `openProjector` to launch the spectator view.
 */
export function useExternalDisplay(): {
  hasExternalDisplay: boolean;
  openProjector: () => Promise<void>;
} {
  const { isIos, isTauri } = usePlatform();
  const [hasExternalDisplay, setHasExternalDisplay] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    const checkDisplay = async () => {
      if (!isTauri) return;
      try {
        const connected = await invoke<boolean>("has_external_display");
        if (!cancelled) setHasExternalDisplay(connected);
      } catch (e) {
        console.error("Failed to check external display status:", e);
      }
    };

    checkDisplay();

    const handleDisplayChange = (e: Event) => {
      const customEvt = e as CustomEvent<{ connected?: boolean; width?: number; height?: number }>;
      if (customEvt.detail && typeof customEvt.detail.connected === "boolean") {
        setHasExternalDisplay(customEvt.detail.connected);
      } else {
        checkDisplay();
      }
    };

    window.addEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
    window.addEventListener("resize", checkDisplay);

    return () => {
      cancelled = true;
      window.removeEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
      window.removeEventListener("resize", checkDisplay);
    };
  }, [isTauri]);

  const openProjector = useCallback(async () => {
    if (isIos && !hasExternalDisplay) return;
    if (!isTauri) {
      window.open(PROJECTOR_VIEW_QUERY, "quest-projector", "width=1280,height=720");
      return;
    }
    try {
      await invoke("open_projector_window");
    } catch (e) {
      console.error("Failed to open projector window:", e);
    }
  }, [isIos, isTauri, hasExternalDisplay]);

  return { hasExternalDisplay, openProjector };
}
