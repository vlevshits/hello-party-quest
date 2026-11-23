import { ChangeEvent, FormEvent, useMemo, useReducer, useRef } from "react";
import { TeamManagerTabId } from "@/types/enums";
import { useTransientMessage } from "@/hooks/infra/useTransientMessage";
import { useLightingSettings } from "@/contexts/SettingsContext";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { getDistinctPaletteColors, pickNextUnusedTeamColor } from "@/data/palettes";
import { generateRandomTeamName } from "@/lib/nameGenerator";
import { useI18n } from "@/hooks/useI18n";

interface TeamFormState {
  activeTab: TeamManagerTabId;
  newTeamName: string;
  manualNewTeamColor: string | null;
  saveTemplateName: string;
  showSaveTemplateForm: boolean;
  editingTeamId: string | null;
  editNameValue: string;
  editColorValue: string;
}

type TeamFormAction =
  | { type: "SET_TAB"; tab: TeamManagerTabId }
  | { type: "SET_NEW_NAME"; name: string }
  | { type: "SET_NEW_COLOR"; color: string }
  | { type: "RESET_NEW_TEAM" }
  | { type: "SET_SAVE_TEMPLATE_NAME"; name: string }
  | { type: "SET_SHOW_SAVE_TEMPLATE"; show: boolean }
  | { type: "RESET_SAVE_TEMPLATE" }
  | { type: "START_EDIT"; teamId: string; name: string; color: string }
  | { type: "SET_EDIT_NAME"; name: string }
  | { type: "SET_EDIT_COLOR"; color: string }
  | { type: "FINISH_EDIT" };

function teamFormReducer(state: TeamFormState, action: TeamFormAction): TeamFormState {
  switch (action.type) {
    case "SET_TAB":
      return { ...state, activeTab: action.tab };
    case "SET_NEW_NAME":
      return { ...state, newTeamName: action.name };
    case "SET_NEW_COLOR":
      return { ...state, manualNewTeamColor: action.color };
    case "RESET_NEW_TEAM":
      return { ...state, newTeamName: "", manualNewTeamColor: null };
    case "SET_SAVE_TEMPLATE_NAME":
      return { ...state, saveTemplateName: action.name };
    case "SET_SHOW_SAVE_TEMPLATE":
      return { ...state, showSaveTemplateForm: action.show };
    case "RESET_SAVE_TEMPLATE":
      return { ...state, saveTemplateName: "", showSaveTemplateForm: false };
    case "START_EDIT":
      return {
        ...state,
        editingTeamId: action.teamId,
        editNameValue: action.name,
        editColorValue: action.color,
      };
    case "SET_EDIT_NAME":
      return { ...state, editNameValue: action.name };
    case "SET_EDIT_COLOR":
      return { ...state, editColorValue: action.color };
    case "FINISH_EDIT":
      return { ...state, editingTeamId: null };
  }
}

export function useTeamForm() {
  const { language, t } = useI18n();
  const { selectedPaletteId } = useLightingSettings();
  const { sessionTeams } = useTeamsState();
  const {
    addSessionTeam,
    createRosterTemplate,
    saveCurrentAsTemplate,
    updateSessionTeam,
    importRostersFromJson,
  } = useTeamsActions();

  const activePaletteColors = useMemo(
    () => getDistinctPaletteColors(selectedPaletteId),
    [selectedPaletteId]
  );

  const suggestedNextColor = useMemo(
    () =>
      pickNextUnusedTeamColor(
        activePaletteColors,
        sessionTeams.map((team) => team.color),
        sessionTeams[sessionTeams.length - 1]?.color
      ),
    [activePaletteColors, sessionTeams]
  );

  const [state, dispatch] = useReducer(teamFormReducer, {
    activeTab: TeamManagerTabId.Session,
    newTeamName: "",
    manualNewTeamColor: null,
    saveTemplateName: "",
    showSaveTemplateForm: false,
    editingTeamId: null,
    editNameValue: "",
    editColorValue: "",
  });

  const newTeamColor = state.manualNewTeamColor ?? suggestedNextColor;

  const { message: feedbackMessage, show: showNotification } = useTransientMessage(3000);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddTeam = (e: FormEvent) => {
    e.preventDefault();
    const existingNames = sessionTeams.map((team) => team.name);
    const name = state.newTeamName.trim() || generateRandomTeamName(language, existingNames);
    addSessionTeam(name, newTeamColor);
    dispatch({ type: "RESET_NEW_TEAM" });
  };

  const handleGenerateRandomName = () => {
    const existingNames = sessionTeams.map((team) => team.name);
    dispatch({ type: "SET_NEW_NAME", name: generateRandomTeamName(language, existingNames) });
  };

  const handleQuickPreset = (count: number) => {
    const generated: string[] = [];
    const usedNames = new Set<string>();
    for (let i = 0; i < count; i++) {
      const name = generateRandomTeamName(language, usedNames);
      usedNames.add(name);
      generated.push(name);
    }
    createRosterTemplate(
      `${count} ${t("teamsCount")}`,
      generated.map((name, idx) => ({
        name,
        color: activePaletteColors[idx % activePaletteColors.length] ?? newTeamColor,
      }))
    );
    showNotification(t("templateSavedSuccess"));
  };

  const handleSaveCurrentAsTemplate = (e: FormEvent) => {
    e.preventDefault();
    if (!state.saveTemplateName.trim()) return;
    saveCurrentAsTemplate(state.saveTemplateName);
    dispatch({ type: "RESET_SAVE_TEMPLATE" });
    showNotification(t("templateSavedSuccess"));
  };

  const handleStartEditTeam = (teamId: string, currentName: string, currentColor: string) => {
    dispatch({ type: "START_EDIT", teamId, name: currentName, color: currentColor });
  };

  const handleSaveEditTeam = (teamId: string) => {
    if (state.editNameValue.trim()) {
      updateSessionTeam(teamId, {
        name: state.editNameValue.trim(),
        color: state.editColorValue,
      });
    }
    dispatch({ type: "FINISH_EDIT" });
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const success = importRostersFromJson(text);
    showNotification(success ? t("importedSuccess") : t("importedFailed"));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return {
    state,
    newTeamColor,
    dispatch,
    activePaletteColors,
    feedbackMessage,
    showNotification,
    fileInputRef,
    handleAddTeam,
    handleGenerateRandomName,
    handleQuickPreset,
    handleSaveCurrentAsTemplate,
    handleStartEditTeam,
    handleSaveEditTeam,
    handleFileInputChange,
  };
}
