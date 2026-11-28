import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useProjectorBroadcaster } from "../hooks/projector/useProjectorBroadcaster";
import { useProjectorReceiver } from "../hooks/projector/useProjectorReceiver";
import { ProjectorSyncPayload } from "../hooks/projector/syncChannel";
import { OperatingMode, RoundStatus, BoxEventStatus } from "../modes/types";
import { LanguageCode, ProjectorColumns, SyncMessageType, ThemeMode } from "../types/enums";
import { SYNC_CHANNEL_NAME } from "../constants";

class MockBroadcastChannel {
  static instances: MockBroadcastChannel[] = [];
  static createdCount = 0;

  readonly name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  closed = false;
  postedMessages: unknown[] = [];

  constructor(name: string) {
    this.name = name;
    MockBroadcastChannel.createdCount += 1;
    MockBroadcastChannel.instances.push(this);
  }

  postMessage(data: unknown) {
    if (this.closed) return;
    this.postedMessages.push(data);
    for (const peer of MockBroadcastChannel.instances) {
      if (peer !== this && !peer.closed && peer.name === this.name && peer.onmessage) {
        peer.onmessage(new MessageEvent("message", { data }));
      }
    }
  }

  close() {
    this.closed = true;
  }

  static reset() {
    MockBroadcastChannel.instances = [];
    MockBroadcastChannel.createdCount = 0;
  }
}

function makePayload(overrides: Partial<ProjectorSyncPayload> = {}): ProjectorSyncPayload {
  return {
    mode: OperatingMode.Simple,
    boxes: [],
    isConnected: false,
    isConnecting: false,
    gameState: { v: 2 },
    language: LanguageCode.En,
    theme: ThemeMode.Dark,
    projectorZoom: 2,
    projectorTitle: "Party Night",
    projectorBgImage: null,
    projectorShowHeader: true,
    projectorShowFooter: true,
    projectorColumns: ProjectorColumns.Auto,
    ...overrides,
  };
}

describe("useProjectorBroadcaster & useProjectorReceiver", () => {
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    vi.useFakeTimers();
    MockBroadcastChannel.reset();
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);
    delete window.webkit;
    delete window.__PROJECTOR_LAST_STATE__;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.stubGlobal("BroadcastChannel", originalBroadcastChannel);
    delete window.webkit;
    delete window.__PROJECTOR_LAST_STATE__;
  });

  it("creates exactly 1 BroadcastChannel across multiple rapid payload updates and closes on unmount", () => {
    const initial = makePayload({ projectorTitle: "Round 1" });
    const { rerender, unmount } = renderHook(
      ({ payload }: { payload: ProjectorSyncPayload }) => useProjectorBroadcaster(payload),
      { initialProps: { payload: initial } }
    );

    expect(MockBroadcastChannel.createdCount).toBe(1);
    const channel = MockBroadcastChannel.instances[0];
    if (!channel) throw new Error("expected MockBroadcastChannel instance");
    expect(channel.name).toBe(SYNC_CHANNEL_NAME);
    expect(channel.closed).toBe(false);

    rerender({ payload: makePayload({ projectorTitle: "Round 2" }) });
    rerender({ payload: makePayload({ projectorTitle: "Round 3" }) });
    rerender({ payload: makePayload({ projectorTitle: "Round 4" }) });

    expect(MockBroadcastChannel.createdCount).toBe(1);
    expect(channel.closed).toBe(false);

    unmount();
    expect(channel.closed).toBe(true);
  });

  it("throttles rapid updates to <= 10 Hz with a trailing send and cleans up timer on unmount", () => {
    const p1 = makePayload({ projectorTitle: "T1" });
    const p2 = makePayload({ projectorTitle: "T2" });
    const p3 = makePayload({ projectorTitle: "T3" });

    const { rerender, unmount } = renderHook(
      ({ payload }: { payload: ProjectorSyncPayload }) => useProjectorBroadcaster(payload),
      { initialProps: { payload: p1 } }
    );

    const channel = MockBroadcastChannel.instances[0];
    if (!channel) throw new Error("expected MockBroadcastChannel instance");
    // Leading edge sends immediately
    expect(channel.postedMessages).toHaveLength(1);
    expect(channel.postedMessages[0]).toEqual({
      type: SyncMessageType.StateSync,
      state: p1,
    });

    // Rapid updates within 100ms should coalesce into a single trailing send
    vi.advanceTimersByTime(20);
    rerender({ payload: p2 });
    vi.advanceTimersByTime(20);
    rerender({ payload: p3 });

    // Still only 1 message sent so far
    expect(channel.postedMessages).toHaveLength(1);

    // Advance past remaining throttle window (60ms more = 100ms total)
    vi.advanceTimersByTime(60);
    expect(channel.postedMessages).toHaveLength(2);
    expect(channel.postedMessages[1]).toEqual({
      type: SyncMessageType.StateSync,
      state: p3,
    });

    // Schedule another throttled update and unmount before it fires
    const p4 = makePayload({ projectorTitle: "T4" });
    vi.advanceTimersByTime(10);
    rerender({ payload: p4 });
    expect(channel.postedMessages).toHaveLength(2);

    unmount();
    vi.advanceTimersByTime(200);
    expect(channel.postedMessages).toHaveLength(2);
  });

  it("responds immediately to RequestSync with the latest payload", () => {
    const p1 = makePayload({ projectorTitle: "Initial" });
    const p2 = makePayload({ projectorTitle: "Latest" });

    const { rerender } = renderHook(
      ({ payload }: { payload: ProjectorSyncPayload }) => useProjectorBroadcaster(payload),
      { initialProps: { payload: p1 } }
    );

    vi.advanceTimersByTime(10);
    rerender({ payload: p2 });

    const broadcasterChannel = MockBroadcastChannel.instances[0];
    if (!broadcasterChannel) throw new Error("expected MockBroadcastChannel instance");
    const peerChannel = new MockBroadcastChannel(SYNC_CHANNEL_NAME);
    const received: unknown[] = [];
    peerChannel.onmessage = (e) => {
      received.push(e.data);
    };

    peerChannel.postMessage({ type: SyncMessageType.RequestSync });

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({
      type: SyncMessageType.StateSync,
      state: p2,
    });
    expect(broadcasterChannel.postedMessages[broadcasterChannel.postedMessages.length - 1]).toEqual({
      type: SyncMessageType.StateSync,
      state: p2,
    });
  });

  it("forwards StateSync to WebKit projectorSync handler and __PROJECTOR_LAST_STATE__", () => {
    const webkitSync = vi.fn();
    window.webkit = {
      messageHandlers: {
        projectorSync: { postMessage: webkitSync },
      },
    };

    const payload = makePayload({ projectorTitle: "WebKit Sync" });
    renderHook(() => useProjectorBroadcaster(payload));

    expect(window.__PROJECTOR_LAST_STATE__).toEqual(payload);
    expect(webkitSync).toHaveBeenCalledTimes(1);
    expect(webkitSync).toHaveBeenCalledWith(JSON.stringify(payload));
  });

  it("useProjectorReceiver sends RequestSync on mount and updates all fields via useReducer on StateSync", () => {
    const webkitRequest = vi.fn();
    window.webkit = {
      messageHandlers: {
        requestProjectorSync: { postMessage: webkitRequest },
      },
    };

    const peer = new MockBroadcastChannel(SYNC_CHANNEL_NAME);
    const peerReceived: unknown[] = [];
    peer.onmessage = (e) => {
      peerReceived.push(e.data);
    };

    const { result, unmount } = renderHook(() => useProjectorReceiver());

    expect(peerReceived).toEqual([{ type: SyncMessageType.RequestSync }]);
    expect(webkitRequest).toHaveBeenCalledTimes(1);
    expect(webkitRequest).toHaveBeenCalledWith("");

    const fullSnapshot: ProjectorSyncPayload = {
      mode: OperatingMode.FirstWin,
      boxes: [
        {
          id: 1,
          name: "Box 1",
          color: "#ff0000",
          isLocked: false,
          lastEvent: BoxEventStatus.Pressed,
          lastEventTime: "12:00:00",
        },
      ],
      isConnected: true,
      isConnecting: false,
      gameState: { v: 2, common: { roundStatus: RoundStatus.Active, winnerId: 1 } },
      language: LanguageCode.Ru,
      theme: ThemeMode.Light,
      projectorZoom: 1.5,
      projectorTitle: "Final Round",
      projectorBgImage: "data:image/png;base64,abc",
      projectorShowHeader: false,
      projectorShowFooter: false,
      projectorColumns: ProjectorColumns.Two,
    };

    act(() => {
      peer.postMessage({
        type: SyncMessageType.StateSync,
        state: fullSnapshot,
      });
    });

    expect(result.current).toEqual(fullSnapshot);

    // Also accepts window.postMessage from iOS WebKit evaluateJavaScript bridge
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: SyncMessageType.StateSync,
            state: { projectorTitle: "iPad External" },
          },
        })
      );
    });

    expect(result.current.projectorTitle).toBe("iPad External");
    expect(result.current.mode).toBe(OperatingMode.FirstWin);

    // Ignores incompatible gameState payload versions cleanly (v !== 2)
    act(() => {
      peer.postMessage({
        type: SyncMessageType.StateSync,
        state: {
          projectorTitle: "Still Works",
          gameState: { v: 1, common: { roundStatus: RoundStatus.Finished } },
        },
      });
    });

    expect(result.current.projectorTitle).toBe("Still Works");
    expect(result.current.gameState).toEqual({
      v: 2,
      common: { roundStatus: RoundStatus.Active, winnerId: 1 },
    });

    unmount();
  });

  it("useProjectorBroadcaster stamps v: 2 on gameState when omitted", () => {
    const payload = makePayload({ gameState: {} });
    renderHook(() => useProjectorBroadcaster(payload));

    const channel = MockBroadcastChannel.instances[0];
    if (!channel) throw new Error("expected MockBroadcastChannel instance");
    expect(channel.postedMessages[0]).toEqual({
      type: SyncMessageType.StateSync,
      state: expect.objectContaining({
        gameState: { v: 2 },
      }),
    });
  });
});
