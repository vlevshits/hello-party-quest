import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Holds a transient feedback value that auto-clears after `ms` milliseconds.
 * Clears any pending timeout on re-trigger and on unmount.
 */
export function useTransientMessage<T = string>(ms = 3000): {
  message: T | null;
  show: (msg: T) => void;
  clear: () => void;
} {
  const [message, setMessage] = useState<T | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    clearTimer();
    setMessage(null);
  }, [clearTimer]);

  const show = useCallback(
    (msg: T) => {
      clearTimer();
      setMessage(msg);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setMessage(null);
      }, ms);
    },
    [clearTimer, ms]
  );

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  return { message, show, clear };
}
