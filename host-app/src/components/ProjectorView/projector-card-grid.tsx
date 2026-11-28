import { Children, createContext, useContext, useMemo, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { ProjectorColumns } from "../../types/enums";

export type ProjectorCardGridGap = "sm" | "md" | "lg";

interface GapSpec {
  className: string;
  rem: number;
}

const GAP_SPECS: Record<ProjectorCardGridGap, GapSpec> = {
  sm: { className: "gap-3", rem: 0.75 },
  md: { className: "gap-4", rem: 1 },
  lg: { className: "gap-6", rem: 1.5 },
};

interface ProjectorLayoutContextValue {
  columns: ProjectorColumns;
}

const ProjectorLayoutContext = createContext<ProjectorLayoutContextValue>({
  columns: ProjectorColumns.Auto,
});

export interface ProjectorLayoutProviderProps {
  columns?: ProjectorColumns;
  children: ReactNode;
}

export function ProjectorLayoutProvider({
  columns = ProjectorColumns.Auto,
  children,
}: ProjectorLayoutProviderProps) {
  const value = useMemo(() => ({ columns }), [columns]);
  return (
    <ProjectorLayoutContext.Provider value={value}>
      {children}
    </ProjectorLayoutContext.Provider>
  );
}

export function useProjectorLayout(): ProjectorLayoutContextValue {
  return useContext(ProjectorLayoutContext);
}

/**
 * Resolves the number of cards per row for a projector card grid.
 * In Auto mode, fits 1..defaultAutoMax cards on a single full-width row and
 * balances 5+ cards evenly across rows (e.g. for max 4: 5 -> 3+2, 6 -> 3+3).
 */
export function resolveProjectorGridColumns(
  itemCount: number,
  columnsSetting: ProjectorColumns = ProjectorColumns.Auto,
  defaultAutoMax = 4
): number {
  if (itemCount <= 1) return 1;

  if (columnsSetting !== ProjectorColumns.Auto) {
    const fixedMax = Number(columnsSetting);
    if (Number.isFinite(fixedMax) && fixedMax >= 1) {
      return Math.min(itemCount, Math.floor(fixedMax));
    }
  }

  const safeAutoMax = Math.max(1, Math.floor(defaultAutoMax));
  if (itemCount <= safeAutoMax) {
    return itemCount;
  }

  const rows = Math.ceil(itemCount / safeAutoMax);
  return Math.ceil(itemCount / rows);
}

export interface ProjectorCardGridProps {
  children: ReactNode;
  defaultAutoMax?: number;
  gap?: ProjectorCardGridGap;
  columns?: ProjectorColumns;
  className?: string;
}

export function ProjectorCardGrid({
  children,
  defaultAutoMax = 4,
  gap = "lg",
  columns,
  className,
}: ProjectorCardGridProps) {
  const layout = useProjectorLayout();
  const effectiveColumns = columns ?? layout.columns;
  const items = Children.toArray(children);
  const cols = resolveProjectorGridColumns(items.length, effectiveColumns, defaultAutoMax);
  const gapSpec = GAP_SPECS[gap];
  const basis =
    cols <= 1
      ? "100%"
      : `calc((100% - ${(cols - 1) * gapSpec.rem}rem) / ${cols})`;

  return (
    <div
      data-projector-cols={cols}
      className={cn("flex flex-wrap justify-center items-stretch", gapSpec.className, className)}
    >
      {items.map((child, idx) => (
        <div
          key={
            typeof child === "object" && child !== null && "key" in child && child.key != null
              ? child.key
              : idx
          }
          style={{ flex: `0 1 ${basis}`, width: basis, maxWidth: basis }}
          className="flex min-w-0"
        >
          {child}
        </div>
      ))}
    </div>
  );
}
