import { useState, useCallback, useEffect, useRef } from "react";
import { StorageKey } from "../../types/enums";
import { StorageCodec, readStorage, writeStorage } from "../../lib/storage";

export interface UsePersistentStateOptions {
  sync?: boolean;
}

export function usePersistentState<T>(
  key: StorageKey,
  codec: StorageCodec<T>,
  opts?: UsePersistentStateOptions
): [T, (next: T | ((prev: T) => T)) => void] {
  const sync = opts?.sync ?? false;
  const codecRef = useRef(codec);

  useEffect(() => {
    codecRef.current = codec;
  }, [codec]);

  const [state, setState] = useState<T>(() => codec.parse(readStorage(key)));
  const stateRef = useRef<T>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved =
        typeof next === "function" ? (next as (p: T) => T)(stateRef.current) : next;
      stateRef.current = resolved;
      writeStorage(key, codecRef.current.serialize(resolved));
      setState(resolved);
    },
    [key]
  );

  useEffect(() => {
    if (!sync || typeof window === "undefined") return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key === key) {
        const parsed = codecRef.current.parse(e.newValue);
        stateRef.current = parsed;
        setState(parsed);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [key, sync]);

  return [state, setValue];
}
