import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/services/soundEngine", () => ({
  soundEngine: {
    playSfx: vi.fn(),
    playSimonTone: vi.fn(),
  },
}));

import { ColorSwatchPicker } from "@/components/ui";
import { TeamManagerModal } from "@/components/TeamManager/TeamManagerModal";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ConnectionProvider } from "@/contexts/ConnectionContext";
import { DevicesProvider } from "@/contexts/DevicesContext";
import { TeamsProvider, useTeamsState } from "@/contexts/TeamsContext";
import { COLOR_PALETTE_PRESETS } from "@/data/palettes";
import { writeStorage } from "@/lib/storage";
import { LanguageCode, StorageKey } from "@/types/enums";

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <SettingsProvider>
          <ConnectionProvider>
            <DevicesProvider>
              <TeamsProvider>{children}</TeamsProvider>
            </DevicesProvider>
          </ConnectionProvider>
        </SettingsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

describe("ColorSwatchPicker & TeamManager color selection", () => {
  beforeEach(() => {
    localStorage.clear();
    writeStorage(StorageKey.Lang, LanguageCode.En);
  });

  it("opens 8 distinct swatches, calls onChange and closes on selection, and supports custom color input", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const colors = COLOR_PALETTE_PRESETS[0].colors;

    render(
      <ColorSwatchPicker
        value="#ff0000"
        colors={colors}
        usedColors={["#00f5ff"]}
        onChange={onChange}
        label="Brand Color"
        customColorLabel="Custom Color"
        usedLabel="In use"
      />
    );

    const trigger = screen.getByRole("button", { name: "Brand Color: #FF0000" });
    await user.click(trigger);

    const group = await screen.findByRole("group", { name: "Brand Color" });
    const swatchButtons = within(group).getAllByRole("button");
    expect(swatchButtons).toHaveLength(8);
    expect(swatchButtons[0]).toHaveAttribute("aria-pressed", "true");
    expect(swatchButtons[1]).toHaveAttribute(
      "aria-label",
      "Brand Color #00F5FF (In use)"
    );

    await user.click(screen.getByRole("button", { name: "Brand Color #FFE600" }));
    expect(onChange).toHaveBeenCalledWith("#ffe600");
    expect(screen.queryByRole("group", { name: "Brand Color" })).not.toBeInTheDocument();

    const nativeInput = screen.getByLabelText("Custom Color");
    expect(nativeInput).toBeInTheDocument();
    const clickSpy = vi.spyOn(nativeInput, "click");

    await user.click(trigger);
    await user.click(await screen.findByRole("button", { name: /Custom Color/ }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("group", { name: "Brand Color" })).not.toBeInTheDocument();

    fireEvent.change(nativeInput, { target: { value: "#12ab34" } });
    expect(onChange).toHaveBeenCalledWith("#12ab34");
  });

  it("shows 8 distinct swatches under MONO_CYAN and assigns distinct colors to 3 consecutive new teams", async () => {
    const user = userEvent.setup();
    writeStorage(StorageKey.SelectedPalette, "MONO_CYAN");

    const capturedColors: string[] = [];

    function TeamsColorObserver() {
      const { sessionTeams } = useTeamsState();
      capturedColors.splice(
        0,
        capturedColors.length,
        ...sessionTeams.map((team) => team.color.toLowerCase())
      );
      return (
        <div data-testid="team-count" data-count={sessionTeams.length}>
          {sessionTeams.map((team) => team.color).join(",")}
        </div>
      );
    }

    render(
      <TestProviders>
        <TeamsColorObserver />
        <TeamManagerModal isOpen onClose={() => {}} />
      </TestProviders>
    );

    // Open the Brand Color swatch picker in TeamForm
    const pickerTrigger = screen.getByRole("button", { name: /^Brand Color:/ });
    await user.click(pickerTrigger);

    const group = await screen.findByRole("group", { name: "Brand Color" });
    const swatchButtons = within(group).getAllByRole("button");
    expect(swatchButtons).toHaveLength(8);

    const swatchHexes = swatchButtons.map((btn) =>
      btn.getAttribute("aria-label")?.match(/#[0-9A-F]{6}/)?.[0]
    );
    expect(new Set(swatchHexes).size).toBe(8);
    expect(swatchHexes).toEqual(
      COLOR_PALETTE_PRESETS[0].colors.map((hex) => hex.toUpperCase())
    );

    // Close popover with Escape without dismissing the modal
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Brand Color" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Team" })).toBeInTheDocument();

    const initialColors = new Set(capturedColors);
    const initialCount = capturedColors.length;

    const nameInput = screen.getByPlaceholderText("Team Name");
    const addButton = screen.getByRole("button", { name: "Add Team" });

    const addedColors: string[] = [];
    for (let i = 1; i <= 3; i++) {
      await user.clear(nameInput);
      await user.type(nameInput, `Squad ${i}`);
      await user.click(addButton);
      const newestColor = capturedColors[capturedColors.length - 1];
      expect(newestColor).toBeDefined();
      if (newestColor) {
        expect(initialColors.has(newestColor)).toBe(false);
        expect(addedColors.includes(newestColor)).toBe(false);
        addedColors.push(newestColor);
      }
    }

    expect(capturedColors).toHaveLength(initialCount + 3);
    expect(new Set(addedColors).size).toBe(3);
  });

  it("supports editing an existing team's color via ColorSwatchPicker and saving with Enter", async () => {
    const user = userEvent.setup();

    function TeamsObserver() {
      const { sessionTeams } = useTeamsState();
      return (
        <div data-testid="first-team">
          {sessionTeams[0] ? `${sessionTeams[0].name}:${sessionTeams[0].color}` : ""}
        </div>
      );
    }

    render(
      <TestProviders>
        <TeamsObserver />
        <TeamManagerModal isOpen onClose={() => {}} />
      </TestProviders>
    );

    const editButton = screen.getByRole("button", { name: "Edit Team Синие Тигры" });
    await user.click(editButton);

    const editInput = screen.getByDisplayValue("Синие Тигры");
    const colorTriggers = screen.getAllByRole("button", { name: /^Brand Color:/ });
    // Second trigger belongs to TeamRow edit mode
    const rowColorTrigger = colorTriggers[1];
    expect(rowColorTrigger).toBeDefined();
    if (rowColorTrigger) {
      await user.click(rowColorTrigger);
    }

    const group = await screen.findByRole("group", { name: "Brand Color" });
    await user.click(within(group).getByRole("button", { name: "Brand Color #FF0099" }));

    await user.clear(editInput);
    await user.type(editInput, "Magenta Tigers{Enter}");

    expect(screen.getByTestId("first-team")).toHaveTextContent("Magenta Tigers:#ff0099");
  });
});
