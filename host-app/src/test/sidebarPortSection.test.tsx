import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SidebarPortSection } from "@/components/Sidebar/sidebar-port-section";
import { I18nProvider } from "@/contexts/I18nContext";
import { SettingsProvider, useProjectorSettingsContext } from "@/contexts/SettingsContext";
import { ConnectionMode } from "@/services/serialReceiver";

const platformMock = vi.hoisted(() => ({
  isIos: false,
  isResolved: true,
}));

const externalDisplayMock = vi.hoisted(() => ({
  hasExternalDisplay: false,
  openProjector: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/hooks/infra/usePlatform", () => ({
  usePlatform: () => platformMock,
}));

vi.mock("@/hooks/infra/useExternalDisplay", () => ({
  useExternalDisplay: () => externalDisplayMock,
}));

vi.mock("@/contexts/ConnectionContext", () => ({
  useConnectionState: () => ({
    isIos: platformMock.isIos,
    connectionMode: ConnectionMode.Serial,
    ports: ["/dev/tty.usbserial-1"],
    bleDevices: [],
    selectedPort: "/dev/tty.usbserial-1",
    isConnected: false,
    isConnecting: false,
    isScanning: false,
    lastPingTime: null,
    logs: [],
    showRawLogs: false,
  }),
  useConnectionActions: () => ({
    setConnectionMode: vi.fn(),
    setSelectedPort: vi.fn(),
    setShowRawLogs: vi.fn(),
    scanPorts: vi.fn(),
    toggleConnection: vi.fn(),
    addLog: vi.fn(),
  }),
}));

function ZoomObserver() {
  const { zoom } = useProjectorSettingsContext();
  return <span data-testid="context-zoom">{zoom}</span>;
}

function renderSidebarPortSection() {
  return render(
    <I18nProvider>
      <SettingsProvider>
        <SidebarPortSection />
        <ZoomObserver />
      </SettingsProvider>
    </I18nProvider>
  );
}

describe("SidebarPortSection", () => {
  beforeEach(() => {
    localStorage.clear();
    platformMock.isIos = false;
    platformMock.isResolved = true;
    externalDisplayMock.hasExternalDisplay = false;
    externalDisplayMock.openProjector.mockReset();
    externalDisplayMock.refresh.mockReset();
  });

  it("hides the Open Projector Screen button on iOS while showing disconnected status and hint", () => {
    platformMock.isIos = true;
    externalDisplayMock.hasExternalDisplay = false;

    renderSidebarPortSection();

    expect(screen.queryByRole("button", { name: /open projector screen/i })).not.toBeInTheDocument();
    expect(screen.getByText("No external display")).toBeInTheDocument();
    expect(screen.getByText("External display required (USB-C / AirPlay)")).toBeInTheDocument();
    expect(screen.getByText("Zoom Level")).toBeInTheDocument();
  });

  it("hides the Open Projector Screen button on iOS and shows connected status without hint when external display is attached", () => {
    platformMock.isIos = true;
    externalDisplayMock.hasExternalDisplay = true;

    renderSidebarPortSection();

    expect(screen.queryByRole("button", { name: /open projector screen/i })).not.toBeInTheDocument();
    expect(screen.getByText("External display connected")).toBeInTheDocument();
    expect(
      screen.queryByText("External display required (USB-C / AirPlay)")
    ).not.toBeInTheDocument();
  });

  it("shows the Open Projector Screen button on desktop and triggers openProjector", () => {
    platformMock.isIos = false;

    renderSidebarPortSection();

    const openButton = screen.getByRole("button", { name: /open projector screen/i });
    expect(openButton).toBeInTheDocument();
    expect(openButton).toBeEnabled();
    expect(screen.queryByText("No external display")).not.toBeInTheDocument();
    expect(screen.queryByText("External display connected")).not.toBeInTheDocument();

    fireEvent.click(openButton);
    expect(externalDisplayMock.openProjector).toHaveBeenCalledTimes(1);
  });

  it("updates projector.zoom in SettingsContext via -, +, and preset buttons", () => {
    renderSidebarPortSection();

    const zoomOutBtn = screen.getByRole("button", { name: "Zoom out" });
    const zoomInBtn = screen.getByRole("button", { name: "Zoom in" });
    const fitPresetBtn = screen.getByRole("button", { name: "1.0× (Fit)" });
    const normalPresetBtn = screen.getByRole("button", { name: "1.5× (Standard)" });
    const fillPresetBtn = screen.getByRole("button", { name: "2.0× (Large)" });

    expect(screen.getByTestId("context-zoom")).toHaveTextContent("2");
    expect(screen.getByText("2.0x")).toBeInTheDocument();
    expect(fillPresetBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(zoomOutBtn);
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("1.75");
    expect(screen.getByText("1.75x")).toBeInTheDocument();
    expect(fillPresetBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("2.25");
    expect(screen.getByText("2.25x")).toBeInTheDocument();

    fireEvent.click(fitPresetBtn);
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("1");
    expect(screen.getByText("1.0x")).toBeInTheDocument();
    expect(fitPresetBtn).toHaveAttribute("aria-pressed", "true");
    expect(zoomOutBtn).toBeDisabled();

    fireEvent.click(normalPresetBtn);
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("1.5");
    expect(screen.getByText("1.5x")).toBeInTheDocument();
    expect(normalPresetBtn).toHaveAttribute("aria-pressed", "true");
    expect(zoomOutBtn).toBeEnabled();

    fireEvent.click(fillPresetBtn);
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("2");
    expect(fillPresetBtn).toHaveAttribute("aria-pressed", "true");

    // Step up to max (3.0x) and ensure + disables
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(zoomInBtn);
    }
    expect(screen.getByTestId("context-zoom")).toHaveTextContent("3");
    expect(screen.getByText("3.0x")).toBeInTheDocument();
    expect(zoomInBtn).toBeDisabled();
  });
});
