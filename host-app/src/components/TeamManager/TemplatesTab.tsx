import { useState } from "react";
import { Download, RefreshCw, Trash2, Upload } from "lucide-react";
import { Badge, Button, ConfirmDialog, Input, TabsContent } from "@/components/ui";
import { ConfirmVariant, TeamManagerTabId } from "@/types/enums";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { useI18n } from "@/hooks/useI18n";
import type { useTeamForm } from "./useTeamForm";

interface TemplatesTabProps {
  form: ReturnType<typeof useTeamForm>;
  onClose: () => void;
}

export function TemplatesTab({ form, onClose }: TemplatesTabProps) {
  const { t } = useI18n();
  const { rosterTemplates, activeTemplateId } = useTeamsState();
  const { loadRosterTemplate, deleteRosterTemplate, exportRostersToJson } = useTeamsActions();
  const { fileInputRef, showNotification, handleQuickPreset, handleFileInputChange } = form;
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<{
    id: string;
    name: string;
  } | null>(null);

  return (
    <TabsContent
      value={TeamManagerTabId.Templates}
      className="flex-1 flex flex-col min-h-0 gap-4 mt-3 overflow-hidden"
    >
      <div className="flex items-center justify-between p-3 bg-muted/40 dark:bg-zinc-900/40 rounded-2xl border border-border/60 shrink-0">
        <span className="text-xs font-semibold text-muted-foreground font-sans">
          {t("quickPresets")}:
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleQuickPreset(2)}
            className="h-7 px-2.5 text-[11px] rounded-xl border-border hover:text-sky-700 dark:hover:text-sky-300"
          >
            {t("quick2Teams")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleQuickPreset(4)}
            className="h-7 px-2.5 text-[11px] rounded-xl border-border hover:text-emerald-700 dark:hover:text-emerald-300"
          >
            {t("quick4Teams")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleQuickPreset(8)}
            className="h-7 px-2.5 text-[11px] rounded-xl border-border hover:text-purple-600 dark:hover:text-purple-300"
          >
            {t("quick8Teams")}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
        {rosterTemplates.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-xs font-sans">
            {t("noPresetsFound")}
          </div>
        ) : (
          rosterTemplates.map((template) => {
            const isCurrent = activeTemplateId === template.id;
            return (
              <div
                key={template.id}
                className={`flex flex-col md:flex-row md:items-center justify-between p-3.5 rounded-2xl border transition-all gap-3 ${
                  isCurrent
                    ? "bg-sky-500/10 dark:bg-sky-950/20 border-sky-500/40 shadow-sm"
                    : "bg-muted/40 dark:bg-zinc-900/30 border-border/60 hover:border-border"
                }`}
              >
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-foreground">{template.name}</h4>
                    {isCurrent && (
                      <Badge className="bg-sky-500/15 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/30 text-[10px] py-0 px-1.5">
                        {t("statusActive")}
                      </Badge>
                    )}
                    <span className="text-[11px] text-muted-foreground font-mono">
                      ({template.teams.length} {t("teamsCount")})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {template.teams.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-card dark:bg-zinc-900/80 border border-border text-[11px] text-foreground/90"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="truncate max-w-[100px]">{m.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                  <Button
                    type="button"
                    variant={isCurrent ? "secondary" : "default"}
                    size="sm"
                    onClick={() => {
                      loadRosterTemplate(template.id);
                      showNotification(t("templateLoadedSuccess"));
                    }}
                    className={`h-8 px-3 text-xs font-semibold rounded-xl ${
                      isCurrent
                        ? "bg-secondary text-sky-700 dark:text-sky-300 border border-sky-500/30"
                        : "bg-sky-600 hover:bg-sky-500 text-white"
                    }`}
                  >
                    <RefreshCw className="w-3 h-3 mr-1.5" />
                    {t("loadPreset")}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${t("deleteTemplate")} ${template.name}`}
                    onClick={() =>
                      setPendingDeleteTemplate({ id: template.id, name: template.name })
                    }
                    className="h-8 w-8 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 rounded-xl"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-border/80 shrink-0">
        <Input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInputChange}
          accept=".json"
          className="hidden"
        />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 text-xs border-border text-foreground rounded-xl"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5 text-sky-700 dark:text-sky-400" />
            {t("importPresets")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => exportRostersToJson()}
            className="h-8 text-xs border-border text-foreground rounded-xl"
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-700 dark:text-emerald-400" />
            {t("exportPresets")}
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="h-8 px-4 text-xs text-muted-foreground hover:text-foreground rounded-xl"
        >
          {t("close")}
        </Button>
      </div>

      <ConfirmDialog
        isOpen={pendingDeleteTemplate !== null}
        onClose={() => setPendingDeleteTemplate(null)}
        onConfirm={() => {
          if (pendingDeleteTemplate) {
            deleteRosterTemplate(pendingDeleteTemplate.id);
            setPendingDeleteTemplate(null);
          }
        }}
        title={t("deleteTemplate")}
        description={
          pendingDeleteTemplate
            ? `${pendingDeleteTemplate.name}: ${t("deleteTemplateConfirm")}`
            : t("deleteTemplateConfirm")
        }
        confirmLabel={t("deleteTemplate")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </TabsContent>
  );
}
