import { useEffect } from "react";
import { useLatest } from "./useLatest";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/**
 * Registers a single global `keydown` listener on `window` that dispatches to
 * `handlers` by `mod+<key>` (Cmd/Ctrl), `e.code`, or `e.key`. Ignores events
 * originating inside form fields (`INPUT`, `TEXTAREA`, `SELECT`, `contentEditable`).
 */
export function useGlobalHotkeys(
  handlers: Record<string, (e: KeyboardEvent) => void>,
  enabled = true
): void {
  const handlersRef = useLatest(handlers);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;

      const map = handlersRef.current;
      if (e.metaKey || e.ctrlKey) {
        const modKey = `mod+${e.key.toLowerCase()}`;
        const modHandler = map[modKey];
        if (modHandler) {
          modHandler(e);
        }
        return;
      }

      if (e.altKey) return;

      const handler = map[e.code] ?? map[e.key];
      if (handler) {
        handler(e);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, handlersRef]);
}
