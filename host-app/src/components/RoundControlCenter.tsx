import { Suspense } from "react";
import { AlertCircle, AlertTriangle, RotateCcw } from "lucide-react";
import { Alert, AlertDescription, Button, ErrorBoundary } from "@/components/ui";
import { useBoxes, useDevicesActions } from "@/contexts/DevicesContext";
import { useGameSessionState } from "@/contexts/GameSessionContext";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useStageTurnRecorder } from "@/hooks/session/useStageTurnRecorder";
import { cn } from "@/lib/utils";
import { MODE_REGISTRY } from "@/modes/registry";
import { OperatingMode } from "@/types/enums";

export function RoundControlCenter() {
  const t = useT();
  const { mode, isMasterPaused } = useGameSessionState();
  const boxes = useBoxes();
  const { clearAllPressedStates: onResetPressed } = useDevicesActions();
  const { toast } = useToast();

  useStageTurnRecorder();

  const { Admin, meta } = MODE_REGISTRY[mode] ?? MODE_REGISTRY[OperatingMode.Simple];

  return (
    <section
      className={cn(
        "mb-6 bg-card/40 border backdrop-blur-md rounded-3xl p-5 shadow-xl transition-all duration-300",
        meta.border,
        meta.glow
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">
          {t("roundControl")}
        </span>
      </div>

      {boxes.length === 0 &&
        mode !== OperatingMode.Simple &&
        mode !== OperatingMode.Quiz && (
        <Alert variant="warning" className="mb-4">
          <AlertCircle className="w-4 h-4" />
          <AlertDescription>{t("connectDevicesToStart")}</AlertDescription>
        </Alert>
      )}

      <ErrorBoundary
        resetKeys={[mode]}
        onError={(error, info) => {
          console.error("[ModeAdminError]", error, info);
          toast.error(t("errorGeneric"));
        }}
        fallback={(_error, reset) => (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 dark:bg-red-950/20 p-5 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">{t("errorBoundaryTitle")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("errorGeneric")}</p>
            <Button
              variant="outline"
              className="mt-4 min-h-11 gap-2"
              onClick={() => {
                onResetPressed?.();
                reset();
              }}
            >
              <RotateCcw className="h-4 w-4" />
              {t("errorResetMode")}
            </Button>
          </div>
        )}
      >
        <Suspense fallback={<div className="h-24 animate-pulse rounded-2xl bg-muted/60 dark:bg-zinc-900/40" />}>
          <Admin
            boxes={boxes}
            isMasterPaused={isMasterPaused}
            onResetPressed={onResetPressed}
          />
        </Suspense>
      </ErrorBoundary>
    </section>
  );
}
