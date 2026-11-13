import { useEffect } from "react";
import { serialReceiver, ButtonEventPayload } from "../../services/serialReceiver";
import { useEventCallback } from "./useEventCallback";

/**
 * Subscribes to `serialReceiver.onButtonEvent` with race-safe async `unlisten`
 * cleanup and a stable event callback (never re-subscribes on handler changes).
 */
export function useButtonEvent(
  handler: (payload: ButtonEventPayload) => void,
  enabled = true
): void {
  const stableHandler = useEventCallback(handler);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let unlisten: (() => void) | undefined;

    serialReceiver
      .onButtonEvent((payload) => {
        if (!disposed) {
          stableHandler(payload);
        }
      })
      .then(
        (u) => {
          if (disposed) {
            u();
          } else {
            unlisten = u;
          }
        },
        (err) => {
          if (!disposed) {
            console.warn("[useButtonEvent] Failed to subscribe to button events:", err);
          }
        }
      );

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [enabled, stableHandler]);
}
