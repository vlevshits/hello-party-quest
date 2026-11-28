import { useEffect, useMemo, useRef, useState } from "react";
import { FolderOpen, RotateCcw, Save, User, Users } from "lucide-react";
import { Button, ConfirmDialog, Input, Select, TabsContent } from "@/components/ui";
import { ConfirmVariant, GameFormat, ScoringMode, TeamManagerTabId } from "@/types/enums";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { useI18n } from "@/hooks/useI18n";
import { TeamForm } from "./TeamForm";
import { TeamRow } from "./TeamRow";
import type { useTeamForm } from "./useTeamForm";

interface SessionTabProps {
  form: ReturnType<typeof useTeamForm>;
}

export function SessionTab({ form }: SessionTabProps) {
  const { t } = useI18n();
  const { sessionTeams, rosterTemplates, activeTemplateId, gameFormat, scoringMode } =
    useTeamsState();
  const {
    setGameFormat,
    setScoringMode,
    loadRosterTemplate,
    updateTeamScore,
    removeSessionTeam,
    resetAllScores,
  } = useTeamsActions();

  const {
    state,
    dispatch,
    activePaletteColors,
    showNotification,
    handleAddTeam,
    handleGenerateRandomName,
    handleSaveCurrentAsTemplate,
    handleStartEditTeam,
    handleSaveEditTeam,
  } = form;

  const [pendingConfirm, setPendingConfirm] = useState<
    { type: "resetScores" } | { type: "removeTeam"; teamId: string; teamName: string } | null
  >(null);
  const templateInputRef = useRef<HTMLInputElement>(null);

  const usedTeamColors = useMemo(
    () => sessionTeams.map((team) => team.color),
    [sessionTeams]
  );

  useEffect(() => {
    if (state.showSaveTemplateForm) {
      templateInputRef.current?.focus();
    }
  }, [state.showSaveTemplateForm]);

  return (
    <TabsContent
      value={TeamManagerTabId.Session}
      className="flex-1 flex flex-col min-h-0 gap-3 mt-3 overflow-hidden"
    >
      <div className="flex flex-col gap-2.5 p-3.5 bg-muted/40 dark:bg-zinc-900/60 rounded-2xl border border-border/80 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground whitespace-nowrap">
              {t("gameFormat")}:
            </span>
            <div className="flex items-center gap-1 bg-muted/60 dark:bg-zinc-950 p-1 rounded-xl border border-border">
              <Button
                type="button"
                variant={gameFormat === GameFormat.Team ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={gameFormat === GameFormat.Team}
                onClick={() => setGameFormat(GameFormat.Team)}
                className={`min-h-11 px-3 text-xs rounded-lg gap-1.5 ${
                  gameFormat === GameFormat.Team
                    ? "bg-sky-500/15 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-500/40 font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                {t("teamFormat")}
              </Button>
              <Button
                type="button"
                variant={gameFormat === GameFormat.Solo ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={gameFormat === GameFormat.Solo}
                onClick={() => setGameFormat(GameFormat.Solo)}
                className={`min-h-11 px-3 text-xs rounded-lg gap-1.5 ${
                  gameFormat === GameFormat.Solo
                    ? "bg-amber-500/15 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <User className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {t("soloFormat")}
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground whitespace-nowrap">
              {t("scoringMode")}:
            </span>
            <div className="flex items-center gap-1 bg-muted/60 dark:bg-zinc-950 p-1 rounded-xl border border-border">
              <Button
                type="button"
                variant={scoringMode === ScoringMode.Raw ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={scoringMode === ScoringMode.Raw}
                onClick={() => setScoringMode(ScoringMode.Raw)}
                className={`min-h-11 px-3 text-xs rounded-lg ${
                  scoringMode === ScoringMode.Raw
                    ? "bg-background dark:bg-zinc-800 text-foreground font-bold shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("scoringModeRaw")}
              </Button>
              <Button
                type="button"
                variant={scoringMode === ScoringMode.GrandPrixTiers ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={scoringMode === ScoringMode.GrandPrixTiers}
                onClick={() => setScoringMode(ScoringMode.GrandPrixTiers)}
                className={`min-h-11 px-3 text-xs rounded-lg ${
                  scoringMode === ScoringMode.GrandPrixTiers
                    ? "bg-amber-500/15 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("scoringModeGrandPrix")}
              </Button>
            </div>
          </div>
        </div>

        {rosterTemplates.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {t("loadPreset")}:
              </span>
              <Select
                wrapperClassName="w-auto min-w-[180px]"
                value={activeTemplateId || ""}
                aria-label={t("loadPreset")}
                onChange={(e) => {
                  if (e.target.value) {
                    loadRosterTemplate(e.target.value);
                    showNotification(t("templateLoadedSuccess"));
                  }
                }}
                className="text-xs font-semibold"
              >
                <option value="" disabled>
                  {t("selectTemplate")}...
                </option>
                {rosterTemplates.map((template) => {
                  const hasCountInName =
                    template.name.includes("(") && template.name.includes(")");
                  const label = hasCountInName
                    ? template.name
                    : `${template.name} (${template.teams.length})`;
                  return (
                    <option key={template.id} value={template.id}>
                      {label}
                    </option>
                  );
                })}
              </Select>
            </div>

            <div className="text-[11px] font-mono text-muted-foreground">
              {scoringMode === ScoringMode.GrandPrixTiers
                ? t("grandPrixTiersInfo")
                : t("scoringModeDesc")}
            </div>
          </div>
        )}
      </div>

      <TeamForm
        newTeamName={state.newTeamName}
        newTeamColor={form.newTeamColor}
        paletteColors={activePaletteColors}
        usedColors={usedTeamColors}
        onNameChange={(name) => dispatch({ type: "SET_NEW_NAME", name })}
        onColorChange={(color) => dispatch({ type: "SET_NEW_COLOR", color })}
        onGenerateRandomName={handleGenerateRandomName}
        onSubmit={handleAddTeam}
      />

      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
        {sessionTeams.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground text-xs font-sans">
            {t("noBoxesRegistered")}
          </div>
        ) : (
          sessionTeams.map((team, idx) => (
            <TeamRow
              key={team.id}
              team={team}
              index={idx}
              isEditing={state.editingTeamId === team.id}
              editNameValue={state.editNameValue}
              editColorValue={state.editColorValue}
              paletteColors={activePaletteColors}
              onStartEdit={() => handleStartEditTeam(team.id, team.name, team.color)}
              onSaveEdit={() => handleSaveEditTeam(team.id)}
              onEditNameChange={(name) => dispatch({ type: "SET_EDIT_NAME", name })}
              onEditColorChange={(color) => dispatch({ type: "SET_EDIT_COLOR", color })}
              onUpdateScore={(delta) => updateTeamScore(team.id, delta)}
              onRemove={() =>
                setPendingConfirm({ type: "removeTeam", teamId: team.id, teamName: team.name })
              }
            />
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/80 shrink-0">
        <div className="flex items-center gap-2">
          {state.showSaveTemplateForm ? (
            <form onSubmit={handleSaveCurrentAsTemplate} className="flex flex-wrap items-center gap-1.5">
              <Input
                ref={templateInputRef}
                type="text"
                aria-label={t("presetName")}
                placeholder={t("presetName")}
                value={state.saveTemplateName}
                onChange={(e) => dispatch({ type: "SET_SAVE_TEMPLATE_NAME", name: e.target.value })}
                className="min-h-11 text-xs min-w-[180px] flex-1 sm:w-48 bg-card border-input rounded-xl"
              />
              <Button
                type="submit"
                size="sm"
                className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl"
              >
                <Save className="w-3 h-3 mr-1" />
                {t("saveName")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => dispatch({ type: "SET_SHOW_SAVE_TEMPLATE", show: false })}
                className="h-8 px-2 text-xs text-muted-foreground rounded-xl"
              >
                {t("cancelBuzzToAssign")}
              </Button>
            </form>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => dispatch({ type: "SET_SHOW_SAVE_TEMPLATE", show: true })}
              disabled={sessionTeams.length === 0}
              className="h-8 text-xs border-border text-foreground rounded-xl"
            >
              <Save className="w-3.5 h-3.5 mr-1.5 text-amber-600 dark:text-amber-400" />
              {t("saveAsPreset")}
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPendingConfirm({ type: "resetScores" })}
            className="h-8 text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 rounded-xl"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            {t("resetScores")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          if (pendingConfirm.type === "resetScores") {
            resetAllScores();
          } else {
            removeSessionTeam(pendingConfirm.teamId);
          }
          setPendingConfirm(null);
        }}
        title={pendingConfirm?.type === "resetScores" ? t("resetScores") : t("deleteTeam")}
        description={
          pendingConfirm?.type === "resetScores"
            ? t("resetScoresConfirm")
            : pendingConfirm
              ? `${pendingConfirm.teamName}: ${t("deleteTeamConfirm")}`
              : t("deleteTeamConfirm")
        }
        confirmLabel={
          pendingConfirm?.type === "resetScores" ? t("resetScores") : t("deleteTeam")
        }
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />
    </TabsContent>
  );
}
