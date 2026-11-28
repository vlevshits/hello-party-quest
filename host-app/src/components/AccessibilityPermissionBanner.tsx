import { AlertBanner, Button } from "@/components/ui";
import { useT } from "../contexts/I18nContext";

interface AccessibilityPermissionBannerProps {
  onGrantPermission: () => void;
}

export function AccessibilityPermissionBanner({
  onGrantPermission,
}: AccessibilityPermissionBannerProps) {
  const t = useT();
  return (
    <div className="p-4 border-b border-amber-500/30 dark:border-amber-900/60 bg-amber-500/10 dark:bg-amber-950/20 backdrop-blur-md">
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
