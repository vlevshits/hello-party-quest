import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { TauriEventName } from "../../types/enums";
import { useEventCallback } from "./useEventCallback";

/**
 * Subscribes to a Tauri backend event with race-safe async `unlisten` cleanup
 * (safe under React.StrictMode double-mount and fast unmounts).
 */
export function useTauriEvent<T>(
  eventName: TauriEventName | string,
  handler: (payload: T) => void,
  enabled = true
): void {
  const stableHandler = useEventCallback(handler);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let unlisten: (() => void) | undefined;

    listen<T>(eventName, (event) => {
      if (!disposed) {
        stableHandler(event.payload);
      }
    }).then(
      (u) => {
        if (disposed) {
          u();
        } else {
          unlisten = u;
        }
      },
      (err) => {
        if (!disposed) {
          console.warn(`[useTauriEvent] Failed to listen to "${eventName}":`, err);
        }
      }
    );

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [eventName, enabled, stableHandler]);
}
