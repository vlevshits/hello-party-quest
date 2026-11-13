import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ErrorBoundary } from "@/components/ui";

function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("boom");
  }
  return <div>healthy content</div>;
}

describe("ErrorBoundary", () => {
  it("catches a throwing child, renders fallback, calls onError, and resets on retry", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });
    const onError = vi.fn();

    function Harness() {
      const [shouldThrow, setShouldThrow] = React.useState(true);
      return (
        <ErrorBoundary
          onError={onError}
          fallback={(error, reset) => (
            <div>
              <span>caught: {error.message}</span>
              <button
                type="button"
                onClick={() => {
                  setShouldThrow(false);
                  reset();
                }}
              >
                retry
              </button>
            </div>
          )}
        >
          <ThrowingChild shouldThrow={shouldThrow} />
        </ErrorBoundary>
      );
    }

    render(<Harness />);

    expect(screen.getByText("caught: boom")).toBeInTheDocument();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(Error);

    fireEvent.click(screen.getByRole("button", { name: "retry" }));
    expect(screen.getByText("healthy content")).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
