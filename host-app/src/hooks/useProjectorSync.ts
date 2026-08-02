import { useEffect } from "react";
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
    setGameState
  } = hubState;

  // Apply state payload helper
  const applyState = (s: StatePayload) => {
    if (s.mode !== undefined && setMode) setMode(s.mode);
    if (s.boxes !== undefined && setBoxes) setBoxes(s.boxes);
    if (s.isConnected !== undefined && setIsConnected) setIsConnected(s.isConnected);
    if (s.isConnecting !== undefined && setIsConnecting) setIsConnecting(s.isConnecting);
    if (s.gameState !== undefined && setGameState) setGameState(s.gameState);
  };

  // Projector Receiver Mode: Listen for incoming STATE_SYNC and request initial state
  useEffect(() => {
    if (!isProjector) return;

    let unlistenSync: UnlistenFn | undefined;

    // 1. Listen via Tauri Event API
    listen<StatePayload>("quest-hub-state-sync", (event) => {
      if (event.payload) {
        applyState(event.payload);
      }
    })
      .then((unlisten) => {
        unlistenSync = unlisten;
      })
      .catch(() => {});

    // 2. BroadcastChannel
    const channel = new BroadcastChannel("quest-hub-sync");
    channel.onmessage = (event) => {
      if (event.data && event.data.type === "STATE_SYNC") {
        applyState(event.data.state);
      }
    };

    // 3. LocalStorage Event Listener
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "quest_hub_state_sync" && e.newValue) {
        try {
          const s = JSON.parse(e.newValue);
          applyState(s);
        } catch {}
      }
    };
    window.addEventListener("storage", handleStorage);

    // 4. Window Message Listener (for native Swift eval)
    const handleWindowMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "STATE_SYNC" && e.data.state) {
        applyState(e.data.state);
      }
    };
    window.addEventListener("message", handleWindowMessage);

    // Request Sync via all channels
    emit("quest-hub-request-sync").catch(() => {});
    channel.postMessage({ type: "REQUEST_SYNC" });

    if ((window as any).webkit?.messageHandlers?.requestProjectorSync) {
      try {
        (window as any).webkit.messageHandlers.requestProjectorSync.postMessage("");
      } catch {}
    }

    // Initial check from localStorage
    try {
      const saved = localStorage.getItem("quest_hub_state_sync");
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
  }, [isProjector, setMode, setBoxes, setIsConnected, setIsConnecting, setGameState]);

  // Host Broadcaster Mode: Broadcast STATE_SYNC on every state update
  useEffect(() => {
    if (isProjector) return;

    const payload: StatePayload = {
      mode,
      boxes,
      isConnected,
      isConnecting,
      gameState
    };

    // Store in global window variable for Swift query
    (window as any).__PROJECTOR_LAST_STATE__ = payload;

    // 1. Emit via Tauri Event API
    emit("quest-hub-state-sync", payload).catch(() => {});

    // 2. Native Swift Message Handler Bridge
    if ((window as any).webkit?.messageHandlers?.projectorSync) {
      try {
        (window as any).webkit.messageHandlers.projectorSync.postMessage(
          JSON.stringify(payload)
        );
      } catch {}
    }

    // 3. BroadcastChannel
    const channel = new BroadcastChannel("quest-hub-sync");
    channel.postMessage({
      type: "STATE_SYNC",
      state: payload
    });

    // 4. Save to localStorage
    try {
      localStorage.setItem("quest_hub_state_sync", JSON.stringify(payload));
    } catch {}

    // Listen for REQUEST_SYNC
    let unlistenReq: UnlistenFn | undefined;
    listen("quest-hub-request-sync", () => {
      emit("quest-hub-state-sync", payload).catch(() => {});
    })
      .then((unlisten) => {
        unlistenReq = unlisten;
      })
      .catch(() => {});

    channel.onmessage = (event) => {
      if (event.data && event.data.type === "REQUEST_SYNC") {
        channel.postMessage({
          type: "STATE_SYNC",
          state: payload
        });
      }
    };

    return () => {
      if (unlistenReq) unlistenReq();
      channel.close();
    };
  }, [isProjector, mode, boxes, isConnected, isConnecting, gameState]);
}
