import { FolderOpen, Users } from "lucide-react";
import { ModalShell } from "@/components/ui";
import { TeamManagerTabId } from "@/types/enums";
import { useTeamsState } from "@/contexts/TeamsContext";
import { useI18n } from "@/hooks/useI18n";
import { SessionTab } from "./SessionTab";
import { TemplatesTab } from "./TemplatesTab";
import { useTeamForm } from "./useTeamForm";

interface TeamManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TeamManagerModal({ isOpen, onClose }: TeamManagerModalProps) {
  const { t } = useI18n();
  const { sessionTeams, rosterTemplates } = useTeamsState();
  const form = useTeamForm();

  return (
    <ModalShell<TeamManagerTabId>
      open={isOpen}
      onClose={onClose}
      closeLabel={t("close")}
      icon={<Users className="w-5 h-5" />}
      tone="sky"
      title={t("teamsTitle")}
      description={t("teamDesc")}
      feedback={{ message: form.feedbackMessage }}
      size="xl"
      className="max-h-[85vh]"
      tabs={{
        value: form.state.activeTab,
        onValueChange: (tab) => form.dispatch({ type: "SET_TAB", tab }),
        items: [
          {
            value: TeamManagerTabId.Session,
            label: `${t("activeRoster")} (${sessionTeams.length})`,
            icon: <Users className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />,
          },
          {
            value: TeamManagerTabId.Templates,
            label: `${t("rosterTemplates")} (${rosterTemplates.length})`,
            icon: <FolderOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
          },
        ],
      }}
    >
      <SessionTab form={form} />
      <TemplatesTab form={form} onClose={onClose} />
    </ModalShell>
  );
}
