import { Minus, Plus } from "lucide-react";
import { Button, SegmentedControl } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useT } from "../../contexts/I18nContext";
import {
  useProjectorSettingsContext,
  useSettingsActions,
} from "../../contexts/SettingsContext";
import { ProjectorZoomPreset } from "../../types/enums";

const MIN_PROJECTOR_ZOOM = 1;
const MAX_PROJECTOR_ZOOM = 3;
const PROJECTOR_ZOOM_STEP = 0.25;

function formatProjectorZoom(zoom: number): string {
  return zoom % 1 === 0 ? `${zoom}.0x` : `${zoom}x`;
}

function splitZoomPresetLabel(label: string): [string, string] {
  const spaceIdx = label.indexOf(" ");
  if (spaceIdx === -1) return [label, ""];
  const scale = label.slice(0, spaceIdx);
  const rest = label.slice(spaceIdx + 1).trim();
  const cleaned = rest.replace(/^\((.*)\)$/, "$1").trim();
  return [scale, cleaned || rest];
}

export interface ProjectorZoomControlProps {
  compact?: boolean;
}

export function ProjectorZoomControl({ compact = false }: ProjectorZoomControlProps) {
  const t = useT();
  const { zoom } = useProjectorSettingsContext();
  const { setProjectorZoom } = useSettingsActions();

  const presetOptions = [
    { value: ProjectorZoomPreset.Fit, label: t("presetFit") },
    { value: ProjectorZoomPreset.Normal, label: t("presetNormal") },
    { value: ProjectorZoomPreset.Fill, label: t("presetFill") },
  ];

  const handleDecrement = () => {
    setProjectorZoom(
      Math.max(MIN_PROJECTOR_ZOOM, Number((zoom - PROJECTOR_ZOOM_STEP).toFixed(2)))
    );
  };

  const handleIncrement = () => {
    setProjectorZoom(
      Math.min(MAX_PROJECTOR_ZOOM, Number((zoom + PROJECTOR_ZOOM_STEP).toFixed(2)))
    );
  };

  const formattedZoom = formatProjectorZoom(zoom);

  if (compact) {
    return (
      <div className="flex flex-col gap-2 w-full">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {t("projectorZoom")}
        </span>

        <div className="flex items-center justify-between bg-muted/60 dark:bg-zinc-950/80 border border-border rounded-xl p-1 shadow-inner">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleDecrement}
            disabled={zoom <= MIN_PROJECTOR_ZOOM}
            className="min-h-11 min-w-11 rounded-lg text-foreground/80 hover:text-foreground"
            aria-label={t("zoomOut")}
            title={t("zoomOut")}
          >
            <Minus className="w-4 h-4" />
          </Button>
          <span className="flex-1 font-mono text-sm font-bold text-sky-600 dark:text-sky-400 text-center select-none tabular-nums">
            {formattedZoom}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleIncrement}
            disabled={zoom >= MAX_PROJECTOR_ZOOM}
            className="min-h-11 min-w-11 rounded-lg text-foreground/80 hover:text-foreground"
            aria-label={t("zoomIn")}
            title={t("zoomIn")}
          >
            <Plus className="w-4 h-4" />
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-muted/60 dark:bg-zinc-950/80 border border-border rounded-xl p-1 shadow-inner">
          {presetOptions.map((opt) => {
            const isSelected = opt.value === zoom;
            const [scaleText, presetName] = splitZoomPresetLabel(opt.label);
            return (
              <Button
                key={opt.value}
                type="button"
                variant="ghost"
                aria-pressed={isSelected}
                aria-label={opt.label}
                onClick={() => setProjectorZoom(opt.value)}
                className={cn(
                  "min-h-11 h-auto w-full px-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 text-center tracking-normal",
                  isSelected
                    ? "bg-background dark:bg-zinc-800 text-sky-600 dark:text-sky-400 font-bold shadow-sm dark:shadow-black/30 border border-border/80 dark:border-zinc-700/50 hover:bg-background dark:hover:bg-zinc-800 hover:text-sky-600 dark:hover:text-sky-400"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                )}
              >
                <span className="font-mono text-[11px] font-bold leading-none whitespace-nowrap">
                  {scaleText}
                </span>
                <span className="text-[10px] font-medium leading-tight whitespace-nowrap truncate max-w-full opacity-85">
                  {presetName}
                </span>
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl<ProjectorZoomPreset>
        size="md"
        value={zoom as ProjectorZoomPreset}
        onChange={setProjectorZoom}
        options={presetOptions}
        className="bg-muted/60 dark:bg-zinc-950/80 border-border p-1 font-mono"
      />

      <div className="flex items-center bg-muted/60 dark:bg-zinc-950/80 border border-border rounded-xl p-1 shadow-inner">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleDecrement}
          disabled={zoom <= MIN_PROJECTOR_ZOOM}
          className="min-h-11 min-w-11 rounded-lg text-foreground/80 hover:text-foreground"
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
        >
          <Minus className="w-4 h-4" />
        </Button>
        <span className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400 w-16 text-center select-none tabular-nums">
          {formattedZoom}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleIncrement}
          disabled={zoom >= MAX_PROJECTOR_ZOOM}
          className="min-h-11 min-w-11 rounded-lg text-foreground/80 hover:text-foreground"
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
        >
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
