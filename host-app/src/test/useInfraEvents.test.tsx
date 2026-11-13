import { StrictMode } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, renderHook, act } from "@testing-library/react";
import { listen } from "@tauri-apps/api/event";
import { serialReceiver, ButtonEventPayload } from "@/services/serialReceiver";
import { TauriEventName } from "@/types/enums";
import { useLatest } from "@/hooks/infra/useLatest";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useTauriEvent } from "@/hooks/infra/useTauriEvent";
import { useButtonEvent } from "@/hooks/infra/useButtonEvent";

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useLatest", () => {
  it("keeps ref identity stable and updates .current across renders", () => {
    const { result, rerender } = renderHook(({ val }) => useLatest(val), {
      initialProps: { val: "initial" },
    });

    const initialRef = result.current;
    expect(initialRef.current).toBe("initial");

    rerender({ val: "updated" });
    expect(result.current).toBe(initialRef);
    expect(result.current.current).toBe("updated");
  });
});

describe("useEventCallback", () => {
  it("preserves function identity across re-renders while calling the latest closure", () => {
    const { result, rerender } = renderHook(
      ({ multiplier }) => useEventCallback((n: number) => n * multiplier),
      { initialProps: { multiplier: 2 } }
    );

    const stableFn = result.current;
    expect(stableFn(5)).toBe(10);

    rerender({ multiplier: 10 });
    expect(result.current).toBe(stableFn);
    expect(result.current(5)).toBe(50);
  });
});

describe("useTauriEvent", () => {
  const mockedListen = vi.mocked(listen);

  beforeEach(() => {
    mockedListen.mockReset();
  });

  it("cleans up properly under React.StrictMode double-mount leaving one live subscription", async () => {
    const unlistenFns: Array<ReturnType<typeof vi.fn>> = [];
    const capturedCallbacks: Array<(event: { payload: string }) => void> = [];

    mockedListen.mockImplementation(async (_name, cb) => {
      const unlisten = vi.fn();
      unlistenFns.push(unlisten);
      capturedCallbacks.push(cb as (event: { payload: string }) => void);
      return unlisten;
    });

    const received: string[] = [];
    function TestListener() {
      useTauriEvent<string>(TauriEventName.SerialRx, (payload) => {
        received.push(payload);
      });
      return null;
    }

    const { unmount } = render(
      <StrictMode>
        <TestListener />
      </StrictMode>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockedListen).toHaveBeenCalledTimes(2);
    expect(unlistenFns[0]).toHaveBeenCalledTimes(1);
    expect(unlistenFns[1]).not.toHaveBeenCalled();

    // Only the second (live) subscription should deliver events
    act(() => {
      capturedCallbacks[1]?.({ payload: "PING" });
    });
    expect(received).toEqual(["PING"]);

    unmount();
    expect(unlistenFns[1]).toHaveBeenCalledTimes(1);
  });

  it("calls unlisten even if unmounted before listen() resolves", async () => {
    const deferred = createDeferred<() => void>();
    let capturedCb: ((event: { payload: string }) => void) | undefined;

    mockedListen.mockImplementation((_name, cb) => {
      capturedCb = cb as (event: { payload: string }) => void;
      return deferred.promise;
    });

    const handler = vi.fn();
    const { unmount } = renderHook(() =>
      useTauriEvent<string>(TauriEventName.SerialRx, handler)
    );

    // Unmount BEFORE listen() promise resolves
    unmount();

    const unlisten = vi.fn();
    await act(async () => {
      deferred.resolve(unlisten);
      await deferred.promise;
    });

    expect(unlisten).toHaveBeenCalledTimes(1);

    // Any stray event fired after unmount is ignored
    act(() => {
      capturedCb?.({ payload: "LATE_MSG" });
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("does not re-subscribe when handler changes and respects enabled flag", async () => {
    const unlisten = vi.fn();
    let capturedCb: ((event: { payload: string }) => void) | undefined;

    mockedListen.mockImplementation(async (_name, cb) => {
      capturedCb = cb as (event: { payload: string }) => void;
      return unlisten;
    });

    const calls: string[] = [];
    const { rerender } = renderHook(
      ({ tag, enabled }) =>
        useTauriEvent<string>(
          TauriEventName.SerialRx,
          (payload) => calls.push(`${tag}:${payload}`),
          enabled
        ),
      { initialProps: { tag: "v1", enabled: false } }
    );

    expect(mockedListen).not.toHaveBeenCalled();

    rerender({ tag: "v1", enabled: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockedListen).toHaveBeenCalledTimes(1);

    rerender({ tag: "v2", enabled: true });
    expect(mockedListen).toHaveBeenCalledTimes(1);

    act(() => {
      capturedCb?.({ payload: "OK" });
    });
    expect(calls).toEqual(["v2:OK"]);

    rerender({ tag: "v2", enabled: false });
    expect(unlisten).toHaveBeenCalledTimes(1);
  });
});

describe("useButtonEvent", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("cleans up properly under React.StrictMode double-mount leaving one live subscription", async () => {
    const unlistenFns: Array<ReturnType<typeof vi.fn>> = [];
    const capturedCallbacks: Array<(payload: ButtonEventPayload) => void> = [];

    const spy = vi
      .spyOn(serialReceiver, "onButtonEvent")
      .mockImplementation(async (cb) => {
        const unlisten = vi.fn();
        unlistenFns.push(unlisten);
        capturedCallbacks.push(cb);
        return unlisten;
      });

    const received: number[] = [];
    function TestButtonListener() {
      useButtonEvent((payload) => {
        received.push(payload.box_id);
      });
      return null;
    }

    const { unmount } = render(
      <StrictMode>
        <TestButtonListener />
      </StrictMode>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(spy).toHaveBeenCalledTimes(2);
    expect(unlistenFns[0]).toHaveBeenCalledTimes(1);
    expect(unlistenFns[1]).not.toHaveBeenCalled();

    act(() => {
      capturedCallbacks[1]?.({ box_id: 3, status: "PRESSED" });
    });
    expect(received).toEqual([3]);

    unmount();
    expect(unlistenFns[1]).toHaveBeenCalledTimes(1);
  });

  it("calls unlisten even if unmounted before onButtonEvent() resolves", async () => {
    const deferred = createDeferred<() => void>();
    let capturedCb: ((payload: ButtonEventPayload) => void) | undefined;

    vi.spyOn(serialReceiver, "onButtonEvent").mockImplementation((cb) => {
      capturedCb = cb;
      return deferred.promise;
    });

    const handler = vi.fn();
    const { unmount } = renderHook(() => useButtonEvent(handler));

    unmount();

    const unlisten = vi.fn();
    await act(async () => {
      deferred.resolve(unlisten);
      await deferred.promise;
    });

    expect(unlisten).toHaveBeenCalledTimes(1);

    act(() => {
      capturedCb?.({ box_id: 1, status: "PRESSED" });
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("does not re-subscribe when handler closure updates and respects enabled", async () => {
    const unlisten = vi.fn();
    let capturedCb: ((payload: ButtonEventPayload) => void) | undefined;

    const spy = vi
      .spyOn(serialReceiver, "onButtonEvent")
      .mockImplementation(async (cb) => {
        capturedCb = cb;
        return unlisten;
      });

    const received: string[] = [];
    const { rerender } = renderHook(
      ({ round, enabled }) =>
        useButtonEvent(
          (payload) => received.push(`r${round}:b${payload.box_id}`),
          enabled
        ),
      { initialProps: { round: 1, enabled: true } }
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(spy).toHaveBeenCalledTimes(1);

    rerender({ round: 2, enabled: true });
    expect(spy).toHaveBeenCalledTimes(1);

    act(() => {
      capturedCb?.({ box_id: 4, status: "PRESSED" });
    });
    expect(received).toEqual(["r2:b4"]);

    rerender({ round: 2, enabled: false });
    expect(unlisten).toHaveBeenCalledTimes(1);
  });
});
