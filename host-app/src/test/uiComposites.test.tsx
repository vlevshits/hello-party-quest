import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SlidersHorizontal, Users } from "lucide-react";
import {
  ConfirmDialog,
  FeedbackBadge,
  IconTile,
  ModalShell,
  SettingsRow,
  SidebarActionButton,
  TabsContent,
} from "@/components/ui";
import { ConfirmVariant } from "@/types/enums";

describe("UI Composites (UI-T-012)", () => {
  it("renders ConfirmDialog with required localized labels and localized closeLabel", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={onConfirm}
        title="Switch Mode?"
        description="Current round will reset."
        confirmLabel="Confirm Switch"
        cancelLabel="Keep Playing"
        closeLabel="Close dialog"
        variant={ConfirmVariant.Warning}
      />
    );

    expect(screen.getByText("Switch Mode?")).toBeInTheDocument();
    expect(screen.getByText("Current round will reset.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm Switch" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Keep Playing" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders FeedbackBadge only when message is present with status role", () => {
    const { rerender } = render(<FeedbackBadge message={null} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    rerender(<FeedbackBadge message="Saved" tone="success" />);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");

    rerender(<FeedbackBadge message="Failed" tone="error" />);
    expect(screen.getByRole("status")).toHaveTextContent("Failed");
  });

  it("renders IconTile with tone and size variants", () => {
    const { container } = render(
      <IconTile tone="amber" size="sm" data-testid="tile">
        <SlidersHorizontal />
      </IconTile>
    );
    const el = container.firstChild as HTMLElement;
    expect(el.className).toContain("w-7 h-7");
    expect(el.className).toContain("text-amber-400");
  });

  it("renders ModalShell with header, feedback badge, tabs, and localized closeLabel", () => {
    const onTabChange = vi.fn();
    render(
      <ModalShell
        open
        onClose={() => {}}
        closeLabel="Закрыть"
        icon={<SlidersHorizontal />}
        tone="sky"
        title="Settings"
        description="Configure app"
        feedback={{ message: "Updated", tone: "success" }}
        tabs={{
          value: "a",
          onValueChange: onTabChange,
          items: [
            { value: "a", label: "Tab A" },
            { value: "b", label: "Tab B" },
          ],
        }}
      >
        <TabsContent value="a">Panel A</TabsContent>
        <TabsContent value="b">Panel B</TabsContent>
      </ModalShell>
    );

    expect(screen.getByText("Settings")).toBeInTheDocument();
    expect(screen.getByText("Configure app")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Updated");
    expect(screen.getByRole("button", { name: "Закрыть" })).toBeInTheDocument();
    expect(screen.getByText("Panel A")).toBeInTheDocument();
  });

  it("renders ModalShell with size='fullscreen' as a full-viewport dialog without floating X close button", () => {
    render(
      <ModalShell
        open
        onClose={() => {}}
        closeLabel="Close fullscreen"
        icon={<SlidersHorizontal />}
        tone="indigo"
        size="fullscreen"
        title="Fullscreen Workspace"
      >
        <div>Workspace Content</div>
      </ModalShell>
    );

    const dialog = screen.getByRole("dialog", { name: "Fullscreen Workspace" });
    expect(dialog.className).toContain("inset-0");
    expect(dialog.className).toContain("w-screen");
    expect(dialog.className).toContain("h-[100dvh]");
    expect(dialog.className).toContain("rounded-none");
    expect(screen.queryByRole("button", { name: "Close fullscreen" })).not.toBeInTheDocument();
    expect(screen.getByText("Workspace Content")).toBeInTheDocument();
  });

  it("renders SettingsRow and SidebarActionButton", () => {
    const onClick = vi.fn();
    render(
      <div>
        <SettingsRow
          title="Show Header"
          description="Display top bar"
          control={<span>Toggle</span>}
        />
        <SidebarActionButton
          icon={<Users />}
          label="Teams"
          onClick={onClick}
          hoverTone="sky"
        />
      </div>
    );

    expect(screen.getByText("Show Header")).toBeInTheDocument();
    expect(screen.getByText("Display top bar")).toBeInTheDocument();
    expect(screen.getByText("Toggle")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Teams" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
