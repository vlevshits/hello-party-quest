import { useEffect, useState } from "react";

/**
 * Returns the current `Date.now()` timestamp, refreshing every `intervalMs`
 * while `enabled` is true. Cleans up the interval on disable or unmount.
 */
export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const id = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);

  return now;
}
