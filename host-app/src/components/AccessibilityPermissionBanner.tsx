import { AlertBanner } from "./ui/display/alert-banner";
import { Button } from "./ui/button/button";
import { TranslateFn } from "../hooks/useI18n";

interface AccessibilityPermissionBannerProps {
  onGrantPermission: () => void;
  t: TranslateFn;
}

export function AccessibilityPermissionBanner({
  onGrantPermission,
  t,
}: AccessibilityPermissionBannerProps) {
  return (
    <div className="p-4 border-b border-amber-900/60 bg-amber-950/20 backdrop-blur-md">
      <AlertBanner
        variant="warning"
        title={t("accessibilityTitle")}
        description={t("accessibilityDesc")}
        action={
          <Button variant="primary" size="sm" onClick={onGrantPermission}>
            {t("grantPermission")}
          </Button>
        }
      />
    </div>
  );
}
