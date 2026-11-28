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

        <div className="flex items-center justify-between bg-zinc-950/80 border border-zinc-800 rounded-xl p-1 shadow-inner">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleDecrement}
            disabled={zoom <= MIN_PROJECTOR_ZOOM}
            className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
            aria-label={t("zoomOut")}
            title={t("zoomOut")}
          >
            <Minus className="w-4 h-4" />
          </Button>
          <span className="flex-1 font-mono text-sm font-bold text-sky-400 text-center select-none tabular-nums">
            {formattedZoom}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleIncrement}
            disabled={zoom >= MAX_PROJECTOR_ZOOM}
            className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
            aria-label={t("zoomIn")}
            title={t("zoomIn")}
          >
            <Plus className="w-4 h-4" />
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-zinc-950/80 border border-zinc-800 rounded-xl p-1 shadow-inner">
          {presetOptions.map((opt) => {
            const isSelected = opt.value === zoom;
            return (
              <Button
                key={opt.value}
                type="button"
                variant="ghost"
                aria-pressed={isSelected}
                onClick={() => setProjectorZoom(opt.value)}
                className={cn(
                  "min-h-11 h-auto w-full px-1.5 py-1.5 rounded-lg text-[10px] leading-tight whitespace-normal text-center font-semibold tracking-normal",
                  isSelected
                    ? "bg-zinc-800 text-sky-400 font-bold shadow shadow-black/30 border border-zinc-700/50 hover:bg-zinc-800 hover:text-sky-400"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/70"
                )}
              >
                {opt.label}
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
        className="bg-zinc-950/80 border-zinc-800 p-1 font-mono"
      />

      <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-1 shadow-inner">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleDecrement}
          disabled={zoom <= MIN_PROJECTOR_ZOOM}
          className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
        >
          <Minus className="w-4 h-4" />
        </Button>
        <span className="font-mono text-sm font-bold text-sky-400 w-16 text-center select-none tabular-nums">
          {formattedZoom}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleIncrement}
          disabled={zoom >= MAX_PROJECTOR_ZOOM}
          className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
        >
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
