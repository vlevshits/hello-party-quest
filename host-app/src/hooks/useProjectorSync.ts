import { useEffect } from "react";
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

  // Projector Receiver Mode: Listen for incoming STATE_SYNC and request initial state
  useEffect(() => {
    if (!isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");

    channel.onmessage = (event) => {
      if (event.data && event.data.type === "STATE_SYNC") {
        const s = event.data.state;
        if (s.mode !== undefined && setMode) setMode(s.mode);
        if (s.boxes !== undefined && setBoxes) setBoxes(s.boxes);
        if (s.isConnected !== undefined && setIsConnected) setIsConnected(s.isConnected);
        if (s.isConnecting !== undefined && setIsConnecting) setIsConnecting(s.isConnecting);
        if (s.gameState !== undefined && setGameState) setGameState(s.gameState);
      }
    };

    channel.postMessage({ type: "REQUEST_SYNC" });

    return () => {
      channel.close();
    };
  }, [isProjector, setMode, setBoxes, setIsConnected, setIsConnecting, setGameState]);

  // Host Broadcaster Mode: Send STATE_SYNC to projector windows
  useEffect(() => {
    if (isProjector) return;

    const channel = new BroadcastChannel("quest-hub-sync");

    const syncState = () => {
      channel.postMessage({
        type: "STATE_SYNC",
        state: {
          mode,
          boxes,
          isConnected,
          isConnecting,
          gameState
        }
      });
    };

    channel.onmessage = (event) => {
      if (event.data && event.data.type === "REQUEST_SYNC") {
        syncState();
      }
    };

    syncState();

    return () => {
      channel.close();
    };
  }, [isProjector, mode, boxes, isConnected, isConnecting, gameState]);
}
