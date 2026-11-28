import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import {
  ProjectorCardGrid,
  ProjectorLayoutProvider,
  resolveProjectorGridColumns,
} from "../components/ProjectorView/projector-card-grid";
import { ProjectorColumns } from "../types/enums";

describe("resolveProjectorGridColumns", () => {
  it("adapts Auto mode across 0..9 items with defaultAutoMax=4", () => {
    expect(resolveProjectorGridColumns(0, ProjectorColumns.Auto, 4)).toBe(1);
    expect(resolveProjectorGridColumns(1, ProjectorColumns.Auto, 4)).toBe(1);
    expect(resolveProjectorGridColumns(2, ProjectorColumns.Auto, 4)).toBe(2);
    expect(resolveProjectorGridColumns(3, ProjectorColumns.Auto, 4)).toBe(3);
    expect(resolveProjectorGridColumns(4, ProjectorColumns.Auto, 4)).toBe(4);
    expect(resolveProjectorGridColumns(5, ProjectorColumns.Auto, 4)).toBe(3);
    expect(resolveProjectorGridColumns(6, ProjectorColumns.Auto, 4)).toBe(3);
    expect(resolveProjectorGridColumns(7, ProjectorColumns.Auto, 4)).toBe(4);
    expect(resolveProjectorGridColumns(8, ProjectorColumns.Auto, 4)).toBe(4);
    expect(resolveProjectorGridColumns(9, ProjectorColumns.Auto, 4)).toBe(3);
  });

  it("adapts Auto mode across 1..7 items with defaultAutoMax=3", () => {
    expect(resolveProjectorGridColumns(1, ProjectorColumns.Auto, 3)).toBe(1);
    expect(resolveProjectorGridColumns(2, ProjectorColumns.Auto, 3)).toBe(2);
    expect(resolveProjectorGridColumns(3, ProjectorColumns.Auto, 3)).toBe(3);
    expect(resolveProjectorGridColumns(4, ProjectorColumns.Auto, 3)).toBe(2);
    expect(resolveProjectorGridColumns(5, ProjectorColumns.Auto, 3)).toBe(3);
    expect(resolveProjectorGridColumns(6, ProjectorColumns.Auto, 3)).toBe(3);
    expect(resolveProjectorGridColumns(7, ProjectorColumns.Auto, 3)).toBe(3);
  });

  it("respects fixed ProjectorColumns and clamps to itemCount when fewer items exist", () => {
    expect(resolveProjectorGridColumns(1, ProjectorColumns.Two, 4)).toBe(1);
    expect(resolveProjectorGridColumns(2, ProjectorColumns.Two, 4)).toBe(2);
    expect(resolveProjectorGridColumns(5, ProjectorColumns.Two, 4)).toBe(2);
    expect(resolveProjectorGridColumns(5, ProjectorColumns.One, 4)).toBe(1);
    expect(resolveProjectorGridColumns(2, ProjectorColumns.Three, 4)).toBe(2);
    expect(resolveProjectorGridColumns(7, ProjectorColumns.Three, 4)).toBe(3);
    expect(resolveProjectorGridColumns(3, ProjectorColumns.Four, 4)).toBe(3);
    expect(resolveProjectorGridColumns(6, ProjectorColumns.Four, 4)).toBe(4);
    expect(resolveProjectorGridColumns(4, ProjectorColumns.Six, 4)).toBe(4);
    expect(resolveProjectorGridColumns(6, ProjectorColumns.Six, 4)).toBe(6);
  });
});

describe("ProjectorCardGrid", () => {
  it("reads columns from ProjectorLayoutProvider and renders centered flex grid", () => {
    const { container } = render(
      <ProjectorLayoutProvider columns={ProjectorColumns.Two}>
        <ProjectorCardGrid defaultAutoMax={4} gap="md">
          <div key="a">Box A</div>
          <div key="b">Box B</div>
          <div key="c">Box C</div>
        </ProjectorCardGrid>
      </ProjectorLayoutProvider>
    );

    const grid = container.querySelector("[data-projector-cols]");
    expect(grid).not.toBeNull();
    expect(grid?.getAttribute("data-projector-cols")).toBe("2");
    expect(grid?.className).toContain("justify-center");
    expect(screen.getByText("Box A")).toBeInTheDocument();
    expect(screen.getByText("Box B")).toBeInTheDocument();
    expect(screen.getByText("Box C")).toBeInTheDocument();
  });

  it("defaults to Auto when rendered outside ProjectorLayoutProvider", () => {
    const { container } = render(
      <ProjectorCardGrid defaultAutoMax={4}>
        <div key="1">Card 1</div>
        <div key="2">Card 2</div>
      </ProjectorCardGrid>
    );

    const grid = container.querySelector("[data-projector-cols]");
    expect(grid?.getAttribute("data-projector-cols")).toBe("2");
  });
});
