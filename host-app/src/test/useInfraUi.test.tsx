import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { invoke } from "@tauri-apps/api/core";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { useTransientMessage } from "@/hooks/infra/useTransientMessage";
import { useGlobalHotkeys } from "@/hooks/infra/useGlobalHotkeys";
import { useDisclosure } from "@/hooks/infra/useDisclosure";
import { useAsyncAction } from "@/hooks/infra/useAsyncAction";
import { useNow } from "@/hooks/infra/useNow";
import { useExternalDisplay } from "@/hooks/infra/useExternalDisplay";
import { resetPlatformCacheForTests } from "@/hooks/infra/usePlatform";

describe("useTransientMessage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("auto-clears the message after ms", () => {
    const { result } = renderHook(() => useTransientMessage<string>(2000));

    expect(result.current.message).toBeNull();

    act(() => {
      result.current.show("Saved!");
    });
    expect(result.current.message).toBe("Saved!");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(result.current.message).toBe("Saved!");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.message).toBeNull();
  });

  it("resets the timer on re-trigger so the old timer does not clear the new message", () => {
    const { result } = renderHook(() => useTransientMessage<string>(2000));

    act(() => {
      result.current.show("First");
    });

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    act(() => {
      result.current.show("Second");
    });
    expect(result.current.message).toBe("Second");

    // 500ms later, the original 2000ms mark has passed, but "Second" must remain
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.message).toBe("Second");

    // Remaining 1500ms clears "Second"
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(result.current.message).toBeNull();
  });

  it("clears pending timeout on unmount", () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const { result, unmount } = renderHook(() => useTransientMessage<string>(3000));

    act(() => {
      result.current.show("Hello");
    });

    const callsBeforeUnmount = clearTimeoutSpy.mock.calls.length;
    unmount();
    expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(callsBeforeUnmount);

    // Advancing timers after unmount must not throw or warn
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    clearTimeoutSpy.mockRestore();
  });
});

describe("useGlobalHotkeys", () => {
  it("fires handlers on keydown for code, key, and mod+key", () => {
    const onSpace = vi.fn();
    const onEscape = vi.fn();
    const onModB = vi.fn();

    renderHook(() =>
      useGlobalHotkeys({
        Space: onSpace,
        Escape: onEscape,
        "mod+b": onModB,
      })
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyB", key: "b", metaKey: true, bubbles: true }));
    });

    expect(onSpace).toHaveBeenCalledTimes(1);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onModB).toHaveBeenCalledTimes(1);
  });

  it("ignores keydown events originating inside INPUT, TEXTAREA, SELECT, or contentEditable", () => {
    const onSpace = vi.fn();
    renderHook(() => useGlobalHotkeys({ Space: onSpace }));

    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const select = document.createElement("select");
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    Object.defineProperty(editable, "isContentEditable", { value: true });

    document.body.append(input, textarea, select, editable);

    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      textarea.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      select.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      editable.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
    });

    expect(onSpace).not.toHaveBeenCalled();

    input.remove();
    textarea.remove();
    select.remove();
    editable.remove();
  });

  it("does not re-bind window keydown listener when handlers object changes", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const firstHandler = vi.fn();
    const secondHandler = vi.fn();

    const { rerender, unmount } = renderHook(
      ({ fn }: { fn: (e: KeyboardEvent) => void }) => useGlobalHotkeys({ Escape: fn }),
      { initialProps: { fn: firstHandler } }
    );

    const keydownAdds = addSpy.mock.calls.filter(([evt]) => evt === "keydown").length;
    expect(keydownAdds).toBe(1);

    rerender({ fn: secondHandler });
    const keydownAddsAfterRerender = addSpy.mock.calls.filter(([evt]) => evt === "keydown").length;
    const keydownRemovesAfterRerender = removeSpy.mock.calls.filter(([evt]) => evt === "keydown").length;
    expect(keydownAddsAfterRerender).toBe(1);
    expect(keydownRemovesAfterRerender).toBe(0);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(firstHandler).not.toHaveBeenCalled();
    expect(secondHandler).toHaveBeenCalledTimes(1);

    unmount();
    const keydownRemovesAfterUnmount = removeSpy.mock.calls.filter(([evt]) => evt === "keydown").length;
    expect(keydownRemovesAfterUnmount).toBe(1);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});

describe("useDisclosure", () => {
  it("manages open, close, and toggle state", () => {
    const { result } = renderHook(() => useDisclosure(false));
    expect(result.current.isOpen).toBe(false);

    act(() => result.current.open());
    expect(result.current.isOpen).toBe(true);

    act(() => result.current.toggle());
    expect(result.current.isOpen).toBe(false);

    act(() => result.current.toggle());
    expect(result.current.isOpen).toBe(true);

    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
  });
});

describe("useAsyncAction", () => {
  it("tracks isPending and returns resolved value on success", async () => {
    let resolveFn!: (v: string) => void;
    const asyncFn = vi.fn(
      () =>
        new Promise<string>((res) => {
          resolveFn = res;
        })
    );

    const { result } = renderHook(() => useAsyncAction(asyncFn));
    expect(result.current.isPending).toBe(false);

    let promise!: Promise<string | undefined>;
    act(() => {
      promise = result.current.run();
    });
    expect(result.current.isPending).toBe(true);

    await act(async () => {
      resolveFn("ok");
      await promise;
    });

    expect(result.current.isPending).toBe(false);
    expect(result.current.error).toBeNull();
    await expect(promise).resolves.toBe("ok");
  });

  it("captures error and calls onError or console.error on failure", async () => {
    const err = new Error("boom");
    const failingFn = vi.fn().mockRejectedValue(err);
    const onError = vi.fn();

    const { result } = renderHook(() => useAsyncAction(failingFn, { onError }));

    let ret: unknown;
    await act(async () => {
      ret = await result.current.run();
    });

    expect(ret).toBeUndefined();
    expect(result.current.isPending).toBe(false);
    expect(result.current.error).toBe(err);
    expect(onError).toHaveBeenCalledWith(err);
  });
});

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks at intervalMs while enabled and stops when disabled", () => {
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useNow(1000, enabled),
      { initialProps: { enabled: true } }
    );

    const initial = result.current;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBeGreaterThanOrEqual(initial + 1000);

    const pausedAt = result.current;
    rerender({ enabled: false });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current).toBe(pausedAt);
  });
});

describe("useExternalDisplay", () => {
  const mockedInvoke = vi.mocked(invoke);
  const originalVisibilityDescriptor = Object.getOwnPropertyDescriptor(document, "visibilityState");

  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nProvider>
      <ToastProvider>{children}</ToastProvider>
    </I18nProvider>
  );

  const setVisibilityState = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => state,
    });
  };

  beforeEach(() => {
    resetPlatformCacheForTests();
    mockedInvoke.mockReset();
    (window as unknown as { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__ = {};
  });

  afterEach(() => {
    delete (window as unknown as { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
    resetPlatformCacheForTests();
    if (originalVisibilityDescriptor) {
      Object.defineProperty(document, "visibilityState", originalVisibilityDescriptor);
    } else {
      delete (document as unknown as { visibilityState?: DocumentVisibilityState }).visibilityState;
    }
  });

  it("re-queries has_external_display on window focus and updates state from false to true", async () => {
    let displayConnected = false;
    mockedInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === "is_ios") return true;
      if (cmd === "has_external_display") return displayConnected;
      return undefined;
    });

    const { result, unmount } = renderHook(() => useExternalDisplay(), { wrapper });

    await waitFor(() => {
      expect(mockedInvoke).toHaveBeenCalledWith("has_external_display");
    });
    expect(result.current.hasExternalDisplay).toBe(false);

    displayConnected = true;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitFor(() => {
      expect(result.current.hasExternalDisplay).toBe(true);
    });

    const displayChecksBeforeUnmount = mockedInvoke.mock.calls.filter(
      ([cmd]) => cmd === "has_external_display"
    ).length;
    expect(displayChecksBeforeUnmount).toBe(2);

    unmount();

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    const displayChecksAfterUnmount = mockedInvoke.mock.calls.filter(
      ([cmd]) => cmd === "has_external_display"
    ).length;
    expect(displayChecksAfterUnmount).toBe(displayChecksBeforeUnmount);
  });

  it("re-queries has_external_display on visibilitychange only when visible", async () => {
    let displayConnected = false;
    mockedInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === "is_ios") return true;
      if (cmd === "has_external_display") return displayConnected;
      return undefined;
    });

    const { result, unmount } = renderHook(() => useExternalDisplay(), { wrapper });

    await waitFor(() => {
      expect(mockedInvoke).toHaveBeenCalledWith("has_external_display");
    });
    expect(result.current.hasExternalDisplay).toBe(false);

    // Hidden transition must not re-query
    displayConnected = true;
    setVisibilityState("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(
      mockedInvoke.mock.calls.filter(([cmd]) => cmd === "has_external_display").length
    ).toBe(1);
    expect(result.current.hasExternalDisplay).toBe(false);

    // Visible transition (e.g., returning from iPadOS Control Center) must re-query
    setVisibilityState("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => {
      expect(result.current.hasExternalDisplay).toBe(true);
    });
    expect(
      mockedInvoke.mock.calls.filter(([cmd]) => cmd === "has_external_display").length
    ).toBe(2);

    unmount();

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(
      mockedInvoke.mock.calls.filter(([cmd]) => cmd === "has_external_display").length
    ).toBe(2);
  });
});
