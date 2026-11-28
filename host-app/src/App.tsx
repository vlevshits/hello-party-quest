import { lazy, Suspense, useCallback } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button, ErrorBoundary } from "@/components/ui";
import { useToast } from "@/contexts/ToastContext";
import { useI18n } from "@/hooks/useI18n";
import { isProjectorView } from "@/lib/appView";

const ProjectorApp = lazy(() => import("./components/App/ProjectorApp"));
const OperatorApp = lazy(() => import("./components/App/OperatorApp"));

function RootErrorFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="min-h-[100dvh] w-screen bg-background text-foreground flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-red-500/30 bg-card/80 dark:bg-zinc-900/60 backdrop-blur-md p-6 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">{t("errorBoundaryTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("errorGeneric")}</p>
        <Button onClick={onRetry} className="mt-5 min-h-11 gap-2">
          <RotateCcw className="h-4 w-4" />
          {t("errorRetry")}
        </Button>
      </div>
    </div>
  );
}

function App() {
  const isProjector = isProjectorView();
  const { toast } = useToast();
  const { t } = useI18n();

  const handleError = useCallback(
    (error: Error, info: React.ErrorInfo) => {
      console.error("[RootErrorBoundary]", error, info);
      toast.error(t("errorGeneric"));
    },
    [toast, t]
  );

  return (
    <ErrorBoundary
      onError={handleError}
      fallback={(_error, reset) => <RootErrorFallback onRetry={reset} />}
    >
      <Suspense fallback={<div className="min-h-[100dvh] w-screen bg-background" />}>
        {isProjector ? <ProjectorApp /> : <OperatorApp />}
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;
