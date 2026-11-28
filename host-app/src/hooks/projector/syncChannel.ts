import { OperatingMode, ButtonBox, GameStateSync } from "../../modes/types";
import { SYNC_CHANNEL_NAME } from "../../constants";
import { SyncMessageType, ThemeMode, ProjectorColumns } from "../../types/enums";
import { Language } from "../useI18n";

export interface ProjectorSyncPayload {
  mode: OperatingMode;
  boxes: ButtonBox[];
  isConnected: boolean;
  isConnecting: boolean;
  gameState: GameStateSync;
  language: Language;
  theme?: ThemeMode;
  projectorZoom: number;
  projectorTitle: string;
  projectorBgImage: string | null;
  projectorShowHeader: boolean;
  projectorShowFooter: boolean;
  projectorColumns?: ProjectorColumns;
}

export type ProjectorSyncMessage =
  | { type: SyncMessageType.RequestSync }
  | { type: SyncMessageType.StateSync; state: Partial<ProjectorSyncPayload> };

// WebKit interface augmentation for iOS native bridge
declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        projectorSync?: {
          postMessage: (message: string) => void;
        };
        requestProjectorSync?: {
          postMessage: (message: string) => void;
        };
      };
    };
    __PROJECTOR_LAST_STATE__?: unknown;
  }
}

export function createSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") {
    return null;
  }
  return new BroadcastChannel(SYNC_CHANNEL_NAME);
}

export function postWebKitProjectorSync(payload: ProjectorSyncPayload): void {
  window.__PROJECTOR_LAST_STATE__ = payload;
  if (window.webkit?.messageHandlers?.projectorSync) {
    try {
      window.webkit.messageHandlers.projectorSync.postMessage(JSON.stringify(payload));
    } catch {
      // Ignore WebKit bridge errors when native handler is unavailable
    }
  }
}

export function postWebKitRequestSync(): void {
  if (window.webkit?.messageHandlers?.requestProjectorSync) {
    try {
      window.webkit.messageHandlers.requestProjectorSync.postMessage("");
    } catch {
      // Ignore WebKit bridge errors when native handler is unavailable
    }
  }
}

export function parseStateSyncMessage(data: unknown): Partial<ProjectorSyncPayload> | null {
  if (!data || typeof data !== "object") return null;
  const msg = data as { type?: unknown; state?: unknown };
  if (msg.type === SyncMessageType.StateSync && msg.state && typeof msg.state === "object") {
    const state = msg.state as Partial<ProjectorSyncPayload>;
    if (
      state.gameState !== undefined &&
      (typeof state.gameState !== "object" ||
        state.gameState === null ||
        state.gameState.v !== 2)
    ) {
      const { gameState: _ignored, ...rest } = state;
      return Object.keys(rest).length > 0 ? rest : null;
    }
    return state;
  }
  return null;
}

export function isRequestSyncMessage(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  return (data as { type?: unknown }).type === SyncMessageType.RequestSync;
}
