import { useEffect, useRef } from "react";
import { useGameSessionActions } from "@/contexts/GameSessionContext";
import { GameStateSync } from "@/modes/types";

export interface UseModeBridgeOptions {
  isRoundActive: boolean;
  sync: Partial<GameStateSync>;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function shallowEqualRecord(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.is(a[key], b[key]));
}

function shallowEqualSync(a: Partial<GameStateSync>, b: Partial<GameStateSync>): boolean {
  const keysA = Object.keys(a) as (keyof GameStateSync)[];
  const keysB = Object.keys(b) as (keyof GameStateSync)[];
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => {
    const valA = a[key];
    const valB = b[key];
    if (Object.is(valA, valB)) return true;
    if (isPlainObject(valA) && isPlainObject(valB)) {
      return shallowEqualRecord(valA, valB);
    }
    return false;
  });
}

/**
 * Synchronizes a mode's active-round flag and projector/session state
 * to `GameSessionContext` (or optional explicit callback overrides).
 */
export function useModeBridge({
  isRoundActive,
  sync,
  onRoundActiveChange,
  onGameStateChange,
}: UseModeBridgeOptions) {
  const { setRoundActive, publishGameState } = useGameSessionActions();
  const activeHandler = onRoundActiveChange ?? setRoundActive;
  const stateHandler = onGameStateChange ?? publishGameState;

  useEffect(() => {
    activeHandler(isRoundActive);
  }, [isRoundActive, activeHandler]);

  const prevSyncRef = useRef<Partial<GameStateSync> | null>(null);
  const prevHandlerRef = useRef(stateHandler);

  useEffect(() => {
    const prev = prevSyncRef.current;
    if (prev && prevHandlerRef.current === stateHandler && shallowEqualSync(prev, sync)) {
      return;
    }
    prevSyncRef.current = sync;
    prevHandlerRef.current = stateHandler;
    stateHandler(sync);
  }, [sync, stateHandler]);
}
