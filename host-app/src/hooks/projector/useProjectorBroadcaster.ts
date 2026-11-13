import { useEffect, useRef } from "react";
import { SyncMessageType } from "../../types/enums";
import { useLatest } from "../infra/useLatest";
import {
  ProjectorSyncPayload,
  createSyncChannel,
  isRequestSyncMessage,
  postWebKitProjectorSync,
} from "./syncChannel";

const SYNC_THROTTLE_MS = 100;

function stampSyncPayload(payload: ProjectorSyncPayload): ProjectorSyncPayload {
  if (payload.gameState.v === 2) {
    return payload;
  }
  return {
    ...payload,
    gameState: {
      ...payload.gameState,
      v: 2,
    },
  };
}

export function useProjectorBroadcaster(payload: ProjectorSyncPayload): void {
  const stampedPayload = stampSyncPayload(payload);
  const latestPayloadRef = useLatest(stampedPayload);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);

  // Create one long-lived BroadcastChannel on mount and handle RequestSync immediately
  useEffect(() => {
    const channel = createSyncChannel();
    channelRef.current = channel;

    const sendNow = (state: ProjectorSyncPayload) => {
      lastSentAtRef.current = Date.now();
      channel?.postMessage({
        type: SyncMessageType.StateSync,
        state,
      });
      postWebKitProjectorSync(state);
    };

    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        if (isRequestSyncMessage(event.data)) {
          if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          sendNow(latestPayloadRef.current);
        }
      };
    }

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (channel) {
        channel.onmessage = null;
        channel.close();
      }
      channelRef.current = null;
      lastSentAtRef.current = 0;
    };
  }, [latestPayloadRef]);

  // Broadcast StateSync when payload changes, throttled to <= 10 Hz (trailing edge)
  useEffect(() => {
    const sendNow = (state: ProjectorSyncPayload) => {
      lastSentAtRef.current = Date.now();
      channelRef.current?.postMessage({
        type: SyncMessageType.StateSync,
        state,
      });
      postWebKitProjectorSync(state);
    };

    const now = Date.now();
    const elapsed = now - lastSentAtRef.current;

    if (lastSentAtRef.current === 0 || elapsed >= SYNC_THROTTLE_MS) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      sendNow(stampedPayload);
      return;
    }

    if (timerRef.current === null) {
      const remaining = SYNC_THROTTLE_MS - elapsed;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        sendNow(latestPayloadRef.current);
      }, remaining);
    }
  }, [stampedPayload, latestPayloadRef]);
}
