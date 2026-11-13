import { useCallback } from "react";
import { useLatest } from "./useLatest";

/**
 * Returns a memoized callback with a stable identity across renders that always
 * invokes the latest `fn` closure.
 */
export function useEventCallback<A extends unknown[], R>(
  fn: (...args: A) => R
): (...args: A) => R {
  const fnRef = useLatest(fn);
  return useCallback((...args: A) => fnRef.current(...args), [fnRef]);
}
