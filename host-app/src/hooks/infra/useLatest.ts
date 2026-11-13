import { useInsertionEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Returns a stable ref whose `.current` always holds the latest `value`.
 * Updated in `useInsertionEffect` so refs are never written during render.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef<T>(value);
  useInsertionEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}
