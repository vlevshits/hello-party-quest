import { useEffect } from "react";
import { OperatingMode, ButtonBox, GameStateSync } from "../modes/types";
import { SYNC_CHANNEL_NAME } from "../constants";
import { SyncMessageType } from "../types/enums";
import { Language } from "./useI18n";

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
  language?: Language;
  setLanguage?: (language: Language) => void;
  projectorZoom?: number;
  setProjectorZoom?: (zoom: number) => void;
  projectorTitle?: string;
  setProjectorTitle?: (title: string) => void;
  projectorBgImage?: string | null;
  setProjectorBgImage?: (bg: string | null) => void;
  projectorShowHeader?: boolean;
  setProjectorShowHeader?: (show: boolean) => void;
  projectorShowFooter?: boolean;
  setProjectorShowFooter?: (show: boolean) => void;
}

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
    language,
    setLanguage,
    projectorZoom,
    setProjectorZoom,
    projectorTitle,
    setProjectorTitle,
    projectorBgImage,
    setProjectorBgImage,
    projectorShowHeader,
    setProjectorShowHeader,
    projectorShowFooter,
    setProjectorShowFooter
  } = hubState;

  // Projector Receiver Mode: Listen for incoming STATE_SYNC and request initial state
  useEffect(() => {
    if (!isProjector) return;

    const handleStateSync = (data: unknown) => {
      if (!data || typeof data !== "object") return;
      const msg = data as { type?: unknown; state?: Partial<ProjectorSyncState> };
      if (msg.type === SyncMessageType.StateSync && msg.state && typeof msg.state === "object") {
        const s = msg.state;
        if (s.mode !== undefined && setMode) setMode(s.mode);
        if (s.boxes !== undefined && setBoxes) setBoxes(s.boxes);
        if (s.isConnected !== undefined && setIsConnected) setIsConnected(s.isConnected);
        if (s.isConnecting !== undefined && setIsConnecting) setIsConnecting(s.isConnecting);
        if (s.gameState !== undefined && setGameState) setGameState(s.gameState);
        if (s.language !== undefined && setLanguage) setLanguage(s.language);
        if (s.projectorZoom !== undefined && setProjectorZoom) setProjectorZoom(s.projectorZoom);
        if (s.projectorTitle !== undefined && setProjectorTitle) setProjectorTitle(s.projectorTitle);
        if (s.projectorBgImage !== undefined && setProjectorBgImage) setProjectorBgImage(s.projectorBgImage);
        if (s.projectorShowHeader !== undefined && setProjectorShowHeader) setProjectorShowHeader(s.projectorShowHeader);
        if (s.projectorShowFooter !== undefined && setProjectorShowFooter) setProjectorShowFooter(s.projectorShowFooter);
      }
    };

    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = (event) => {
      handleStateSync(event.data);
    };

    const handleWindowMessage = (event: MessageEvent) => {
      handleStateSync(event.data);
    };
    window.addEventListener("message", handleWindowMessage);

    channel.postMessage({ type: SyncMessageType.RequestSync });

    if (window.webkit?.messageHandlers?.requestProjectorSync) {
      try {
        window.webkit.messageHandlers.requestProjectorSync.postMessage("");
      } catch { }
    }

    return () => {
      channel.close();
      window.removeEventListener("message", handleWindowMessage);
    };
  }, [isProjector, setMode, setBoxes, setIsConnected, setIsConnecting, setGameState, setLanguage, setProjectorZoom, setProjectorTitle, setProjectorBgImage, setProjectorShowHeader, setProjectorShowFooter]);

  // Host Broadcaster Mode: Send STATE_SYNC to projector windows
  useEffect(() => {
    if (isProjector) return;

    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);

    const syncState = () => {
      const payload = {
        mode,
        boxes,
        isConnected,
        isConnecting,
        gameState,
        language,
        projectorZoom,
        projectorTitle,
        projectorBgImage,
        projectorShowHeader,
        projectorShowFooter
      };
      window.__PROJECTOR_LAST_STATE__ = payload;

      channel.postMessage({
        type: SyncMessageType.StateSync,
        state: payload
      });

      if (window.webkit?.messageHandlers?.projectorSync) {
        try {
          window.webkit.messageHandlers.projectorSync.postMessage(JSON.stringify(payload));
        } catch { }
      }
    };

    channel.onmessage = (event) => {
      if (event.data && event.data.type === SyncMessageType.RequestSync) {
        syncState();
      }
    };

    syncState();

    return () => {
      channel.close();
    };
  }, [isProjector, mode, boxes, isConnected, isConnecting, gameState, language, projectorZoom, projectorTitle, projectorBgImage, projectorShowHeader, projectorShowFooter]);
}
