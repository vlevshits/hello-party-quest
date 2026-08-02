import { useEffect, useCallback } from "react";
import { emit, listen, UnlistenFn } from "@tauri-apps/api/event";
import { OperatingMode, ButtonBox, GameStateSync } from "../modes/types";

export interface ProjectorSyncState {
  mode: OperatingMode;
  setMode?: (mode: OperatingMode) => void;
  boxes: ButtonBox[];
  setBoxes?: (boxes: ButtonBox[] | ((prev: ButtonBox[]) => ButtonBox[])) => void;
  isConnected: boolean;
  setIsConnected?: (connected: boolean) => void;
  isConnecting: boolean;
  setIsConnecting?: (connecting: boolean) => void;
  gameState?: GameStateSync;
  setGameState?: (state: GameStateSync | ((prev: GameStateSync) => GameStateSync)) => void;
}

interface StatePayload {
  mode?: OperatingMode;
  boxes?: ButtonBox[];
  isConnected?: boolean;
  isConnecting?: boolean;
  gameState?: GameStateSync;
}

// Centralized sync channel identifiers and action names (No Magic Strings rule)
const SYNC_CONSTANTS = {
  TAURI_EVENT_STATE_SYNC: "quest-hub-state-sync",
  TAURI_EVENT_REQUEST_SYNC: "quest-hub-request-sync",
  BROADCAST_CHANNEL_NAME: "quest-hub-sync",
  LOCAL_STORAGE_KEY: "quest_hub_state_sync",
  ACTION_STATE_SYNC: "STATE_SYNC",
  ACTION_REQUEST_SYNC: "REQUEST_SYNC",
} as const;

// WebKit & global Window interface augmentation for type safety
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
    __PROJECTOR_LAST_STATE__?: StatePayload;
  }
}

/**
 * Custom React hook for real-time bidirectional state synchronization between
 * the primary host admin app and external projector view instances across multiple
 * webview boundaries (Tauri IPC, WebKit message handlers, LocalStorage, BroadcastChannel).
 */
export function useProjectorSync(
  isProjector: boolean,
  hubState: ProjectorSyncState
) {
  const {
    mode,
    setMode,
    boxes,
    setBoxes,
    isConnected,
    setIsConnected,
    isConnecting,
    setIsConnecting,
    gameState,
    setGameState,
  } = hubState;

  // Safely apply incoming state payload to local component state hooks
  const applyState = useCallback(
    (payload: StatePayload) => {
      if (payload.mode !== undefined && setMode) setMode(payload.mode);
      if (payload.boxes !== undefined && setBoxes) setBoxes(payload.boxes);
      if (payload.isConnected !== undefined && setIsConnected) setIsConnected(payload.isConnected);
      if (payload.isConnecting !== undefined && setIsConnecting) setIsConnecting(payload.isConnecting);
      if (payload.gameState !== undefined && setGameState) setGameState(payload.gameState);
    },
    [setMode, setBoxes, setIsConnected, setIsConnecting, setGameState]
  );

  // ------------------------------------------------------------------
  // Projector Receiver Mode: Listen for incoming state updates & request initial state
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!isProjector) return;

    let unlistenSync: UnlistenFn | undefined;

    // 1. Tauri IPC Event Listener
    listen<StatePayload>(SYNC_CONSTANTS.TAURI_EVENT_STATE_SYNC, (event) => {
      if (event.payload) {
        applyState(event.payload);
      }
    })
      .then((unlisten) => {
        unlistenSync = unlisten;
      })
      .catch(() => {});

    // 2. Same-Origin BroadcastChannel Listener
    const channel = new BroadcastChannel(SYNC_CONSTANTS.BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event) => {
      if (event.data && event.data.type === SYNC_CONSTANTS.ACTION_STATE_SYNC) {
        applyState(event.data.state);
      }
    };

    // 3. LocalStorage Event Listener (cross-window storage sync)
    const handleStorage = (e: StorageEvent) => {
      if (e.key === SYNC_CONSTANTS.LOCAL_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          applyState(parsed);
        } catch {}
      }
    };
    window.addEventListener("storage", handleStorage);

    // 4. Window Message Listener (Native Swift evaluateJavaScript injection bridge)
    const handleWindowMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === SYNC_CONSTANTS.ACTION_STATE_SYNC && e.data.state) {
        applyState(e.data.state);
      }
    };
    window.addEventListener("message", handleWindowMessage);

    // Request initial sync across all communication buses
    emit(SYNC_CONSTANTS.TAURI_EVENT_REQUEST_SYNC).catch(() => {});
    channel.postMessage({ type: SYNC_CONSTANTS.ACTION_REQUEST_SYNC });

    // Request initial state via native WebKit script message handler (iOS)
    if (window.webkit?.messageHandlers?.requestProjectorSync) {
      try {
        window.webkit.messageHandlers.requestProjectorSync.postMessage("");
      } catch {}
    }

    // Initial fallback check from localStorage
    try {
      const saved = localStorage.getItem(SYNC_CONSTANTS.LOCAL_STORAGE_KEY);
      if (saved) {
        applyState(JSON.parse(saved));
      }
    } catch {}

    return () => {
      if (unlistenSync) unlistenSync();
      channel.close();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("message", handleWindowMessage);
    };
  }, [isProjector, applyState]);

  // ------------------------------------------------------------------
  // Host Broadcaster Mode: Broadcast current state payload on every change
  // ------------------------------------------------------------------
  useEffect(() => {
    if (isProjector) return;

    const payload: StatePayload = {
      mode,
      boxes,
      isConnected,
      isConnecting,
      gameState,
    };

    // Store in global window property for native Swift query fallback
    window.__PROJECTOR_LAST_STATE__ = payload;

    // 1. Emit via Tauri Event API
    emit(SYNC_CONSTANTS.TAURI_EVENT_STATE_SYNC, payload).catch(() => {});

    // 2. Native WebKit Script Message Handler Bridge (iOS native external window)
    if (window.webkit?.messageHandlers?.projectorSync) {
      try {
        window.webkit.messageHandlers.projectorSync.postMessage(JSON.stringify(payload));
      } catch {}
    }

    // 3. BroadcastChannel
    const channel = new BroadcastChannel(SYNC_CONSTANTS.BROADCAST_CHANNEL_NAME);
    channel.postMessage({
      type: SYNC_CONSTANTS.ACTION_STATE_SYNC,
      state: payload,
    });

    // 4. LocalStorage
    try {
      localStorage.setItem(SYNC_CONSTANTS.LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {}

    // Handle incoming REQUEST_SYNC from newly opened projector windows
    let unlistenReq: UnlistenFn | undefined;
    listen(SYNC_CONSTANTS.TAURI_EVENT_REQUEST_SYNC, () => {
      emit(SYNC_CONSTANTS.TAURI_EVENT_STATE_SYNC, payload).catch(() => {});
    })
      .then((unlisten) => {
        unlistenReq = unlisten;
      })
      .catch(() => {});

    channel.onmessage = (event) => {
      if (event.data && event.data.type === SYNC_CONSTANTS.ACTION_REQUEST_SYNC) {
        channel.postMessage({
          type: SYNC_CONSTANTS.ACTION_STATE_SYNC,
          state: payload,
        });
      }
    };

    return () => {
      if (unlistenReq) unlistenReq();
      channel.close();
    };
  }, [isProjector, mode, boxes, isConnected, isConnecting, gameState]);
}
