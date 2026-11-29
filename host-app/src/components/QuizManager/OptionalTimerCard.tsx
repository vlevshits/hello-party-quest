import { useEffect, useRef } from "react";
import { Badge, Stepper, Switch } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";

export interface OptionalTimerCardProps {
  seconds: number;
  fallbackSeconds?: number;
  toggleLabel: string;
  stepperLabel: string;
  onChange: (seconds: number) => void;
}

export function OptionalTimerCard({
  seconds,
  fallbackSeconds = 20,
  toggleLabel,
  stepperLabel,
  onChange,
}: OptionalTimerCardProps) {
  const t = useT();
  const safeSeconds = Math.max(0, Math.min(300, seconds));
  const isEnabled = safeSeconds > 0;
  const lastPositiveRef = useRef<number>(
    isEnabled ? safeSeconds : fallbackSeconds > 0 ? fallbackSeconds : 20
  );

  useEffect(() => {
    if (safeSeconds > 0) {
      lastPositiveRef.current = safeSeconds;
    }
  }, [safeSeconds]);

  const handleToggle = (enabled: boolean) => {
    if (!enabled) {
      onChange(0);
      return;
    }
    const restored =
      lastPositiveRef.current > 0
        ? lastPositiveRef.current
        : fallbackSeconds > 0
          ? fallbackSeconds
          : 20;
    onChange(restored);
  };

  return (
    <div className="rounded-2xl border border-border/80 bg-muted/20 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Switch
          variant="indigo"
          checked={isEnabled}
          onCheckedChange={handleToggle}
          label={toggleLabel}
        />
        {!isEnabled && (
          <Badge variant="secondary" className="font-mono text-[10px]">
            {t("quizTimerNoLimit")}
          </Badge>
        )}
      </div>

      {isEnabled && (
        <Stepper
          label={stepperLabel}
          value={safeSeconds}
          min={1}
          max={300}
          step={5}
          unit={t("quizSecondsShort")}
          variant="indigo"
          onChange={onChange}
        />
      )}
    </div>
  );
}
