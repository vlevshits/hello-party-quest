import { Users, SlidersHorizontal } from "lucide-react";
import { SidebarActionButton } from "@/components/ui";
import { SidebarPortSection } from "./Sidebar/sidebar-port-section";
import { useT } from "../contexts/I18nContext";
import { useShellUiActions } from "../contexts/ShellUiContext";
import { ModalId } from "../types/enums";

export function Sidebar() {
  const t = useT();
  const { openModal } = useShellUiActions();
  return (
    <aside className="w-80 h-full flex flex-col shrink-0 border-r border-border/80 glass overflow-y-auto p-5 pb-24 gap-5 custom-scrollbar transition-all duration-300">
      <SidebarPortSection />

      <hr className="border-border/80" />

      {/* Settings & Quick Actions Section */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("settings")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <SidebarActionButton
            icon={<Users className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />}
            label={t("teamsTitle")}
            onClick={() => openModal(ModalId.Teams)}
            hoverTone="sky"
          />

          <SidebarActionButton
            icon={<SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
            label={t("appearanceSettingsTitle")}
            onClick={() => openModal(ModalId.Settings)}
            hoverTone="amber"
          />
        </div>
      </div>
    </aside>
  );
}


