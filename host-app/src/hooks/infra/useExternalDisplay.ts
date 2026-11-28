import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { PROJECTOR_VIEW_QUERY } from "@/constants";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { ExternalDisplayEvent } from "@/types/enums";
import { useAsyncAction } from "./useAsyncAction";
import { usePlatform } from "./usePlatform";

/**
 * Tracks external display availability (AirPlay / HDMI on iPadOS, secondary
 * monitor on desktop) and provides `openProjector` to launch the spectator view.
 */
export function useExternalDisplay(): {
  hasExternalDisplay: boolean;
  openProjector: () => Promise<void>;
} {
  const t = useT();
  const { toast } = useToast();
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

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkDisplay();
      }
    };

    window.addEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
    window.addEventListener("resize", checkDisplay);
    window.addEventListener("focus", checkDisplay);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.removeEventListener(ExternalDisplayEvent.Changed, handleDisplayChange);
      window.removeEventListener("resize", checkDisplay);
      window.removeEventListener("focus", checkDisplay);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isTauri]);

  const { run: invokeOpenProjector } = useAsyncAction(
    async () => {
      await invoke("open_projector_window");
    },
    {
      errorMessage: "Failed to open projector window:",
      onError: () => toast.error(t("errorOpenProjector")),
    }
  );

  const openProjector = useCallback(async () => {
    if (isIos && !hasExternalDisplay) return;
    if (!isTauri) {
      window.open(PROJECTOR_VIEW_QUERY, "quest-projector", "width=1280,height=720");
      return;
    }
    await invokeOpenProjector();
  }, [isIos, isTauri, hasExternalDisplay, invokeOpenProjector]);

  return { hasExternalDisplay, openProjector };
}
