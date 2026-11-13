import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "./useLatest";

/**
 * Wraps an async function with `isPending` and `error` tracking plus
 * consistent error logging / custom `onError` handling.
 */
export function useAsyncAction<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  opts?: { onError?: (e: unknown) => void; errorMessage?: string }
): {
  run: (...args: A) => Promise<R | undefined>;
  isPending: boolean;
  error: unknown;
} {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const mountedRef = useRef(true);
  const fnRef = useLatest(fn);
  const optsRef = useLatest(opts);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      setIsPending(true);
      setError(null);
      try {
        return await fnRef.current(...args);
      } catch (err) {
        if (mountedRef.current) {
          setError(err);
        }
        const currentOpts = optsRef.current;
        if (currentOpts?.errorMessage || !currentOpts?.onError) {
          console.error(currentOpts?.errorMessage ?? "[useAsyncAction] Action failed:", err);
        }
        currentOpts?.onError?.(err);
        return undefined;
      } finally {
        if (mountedRef.current) {
          setIsPending(false);
        }
      }
    },
    [fnRef, optsRef]
  );

  return { run, isPending, error };
}
