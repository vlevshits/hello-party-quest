import { useEffect, useReducer } from "react";
import { OperatingMode } from "../../modes/types";
import { LanguageCode, ProjectorColumns, SyncMessageType, ThemeMode } from "../../types/enums";
import {
  ProjectorSyncPayload,
  createSyncChannel,
  parseStateSyncMessage,
  postWebKitRequestSync,
} from "./syncChannel";

interface ReceiverAction {
  type: SyncMessageType.StateSync;
  state: Partial<ProjectorSyncPayload>;
}

function createInitialState(initial?: Partial<ProjectorSyncPayload>): ProjectorSyncPayload {
  return {
    mode: initial?.mode ?? OperatingMode.Simple,
    boxes: initial?.boxes ?? [],
    isConnected: initial?.isConnected ?? false,
    isConnecting: initial?.isConnecting ?? false,
    gameState: initial?.gameState ?? { v: 2 },
    language: initial?.language ?? LanguageCode.En,
    theme: initial?.theme ?? ThemeMode.Dark,
    projectorZoom: initial?.projectorZoom ?? 2,
    projectorTitle: initial?.projectorTitle ?? "",
    projectorBgImage: initial?.projectorBgImage ?? null,
    projectorShowHeader: initial?.projectorShowHeader ?? true,
    projectorShowFooter: initial?.projectorShowFooter ?? true,
    projectorColumns: initial?.projectorColumns ?? ProjectorColumns.Auto,
  };
}

function projectorReceiverReducer(
  state: ProjectorSyncPayload,
  action: ReceiverAction
): ProjectorSyncPayload {
  const s = action.state;
  return {
    mode: s.mode !== undefined ? s.mode : state.mode,
    boxes: s.boxes !== undefined ? s.boxes : state.boxes,
    isConnected: s.isConnected !== undefined ? s.isConnected : state.isConnected,
    isConnecting: s.isConnecting !== undefined ? s.isConnecting : state.isConnecting,
    gameState: s.gameState !== undefined ? s.gameState : state.gameState,
    language: s.language !== undefined ? s.language : state.language,
    theme: s.theme !== undefined ? s.theme : state.theme,
    projectorZoom: s.projectorZoom !== undefined ? s.projectorZoom : state.projectorZoom,
    projectorTitle: s.projectorTitle !== undefined ? s.projectorTitle : state.projectorTitle,
    projectorBgImage: s.projectorBgImage !== undefined ? s.projectorBgImage : state.projectorBgImage,
    projectorShowHeader:
      s.projectorShowHeader !== undefined ? s.projectorShowHeader : state.projectorShowHeader,
    projectorShowFooter:
      s.projectorShowFooter !== undefined ? s.projectorShowFooter : state.projectorShowFooter,
    projectorColumns:
      s.projectorColumns !== undefined ? s.projectorColumns : state.projectorColumns,
  };
}

export function useProjectorReceiver(
  initialState?: Partial<ProjectorSyncPayload>
): ProjectorSyncPayload {
  const [state, dispatch] = useReducer(
    projectorReceiverReducer,
    initialState,
    createInitialState
  );

  useEffect(() => {
    const handleIncoming = (data: unknown) => {
      const next = parseStateSyncMessage(data);
      if (next) {
        dispatch({ type: SyncMessageType.StateSync, state: next });
      }
    };

    const channel = createSyncChannel();
    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        handleIncoming(event.data);
      };
    }

    const handleWindowMessage = (event: MessageEvent) => {
      handleIncoming(event.data);
    };
    window.addEventListener("message", handleWindowMessage);

    channel?.postMessage({ type: SyncMessageType.RequestSync });
    postWebKitRequestSync();

    return () => {
      if (channel) {
        channel.onmessage = null;
        channel.close();
      }
      window.removeEventListener("message", handleWindowMessage);
    };
  }, []);

  return state;
}
