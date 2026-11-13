import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/services/serialReceiver";

let cachedIosValue: boolean | null = null;
let cachedIosPromise: Promise<boolean> | null = null;

/**
 * Synchronous heuristic for iOS / iPadOS (including iPad desktop-mode Safari).
 */
export function isIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || isTouchMac;
}

/**
 * Resets module-level `is_ios` cache. Intended for unit tests only.
 */
export function resetPlatformCacheForTests(): void {
  cachedIosValue = null;
  cachedIosPromise = null;
}

/**
 * Returns platform flags `{ isIos, isTauri }` and caches the native `is_ios`
 * IPC check at module level so subsequent mounts do not re-invoke it.
 */
export function usePlatform(): { isIos: boolean; isTauri: boolean } {
  const isTauri = isTauriRuntime();
  const [isIos, setIsIos] = useState<boolean>(() => cachedIosValue ?? isIosDevice());

  useEffect(() => {
    if (!isTauri) return;
    if (cachedIosValue !== null) {
      setIsIos(cachedIosValue);
      return;
    }

    let cancelled = false;
    if (!cachedIosPromise) {
      cachedIosPromise = invoke<boolean>("is_ios")
        .then((res) => {
          cachedIosValue = res;
          return res;
        })
        .catch(() => {
          cachedIosPromise = null;
          return isIosDevice();
        });
    }

    cachedIosPromise.then((res) => {
      if (!cancelled) {
        setIsIos(res);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isTauri]);

  return { isIos, isTauri };
}
