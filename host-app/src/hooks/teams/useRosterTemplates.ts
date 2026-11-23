import { useCallback, useState } from "react";
import { DEFAULT_ROSTER_TEMPLATES } from "../../data/defaultRosters";
import { getDistinctPaletteColors } from "../../data/palettes";
import { exportJsonFile } from "../../lib/exportJson";
import { validateImportedRostersPayload } from "../../lib/jsonValidators";
import { readStorage, writeStorage } from "../../lib/storage";
import { StorageKey } from "../../types/enums";
import { Team, TeamRosterTemplate } from "../../types/team";
import { buildRosterTemplate, buildTemplateFromSession } from "./teamReducers";

function loadInitialRosterTemplates(): TeamRosterTemplate[] {
  const saved = readStorage(StorageKey.RosterTemplates);
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as TeamRosterTemplate[];
      }
    } catch (e) {
      console.error("Failed to parse saved roster templates:", e);
    }
  }
  return DEFAULT_ROSTER_TEMPLATES;
}

export function useRosterTemplates() {
  const [rosterTemplates, setRosterTemplatesState] = useState<TeamRosterTemplate[]>(
    loadInitialRosterTemplates
  );

  const saveRosterTemplates = useCallback((templates: TeamRosterTemplate[]) => {
    setRosterTemplatesState(templates);
    writeStorage(StorageKey.RosterTemplates, JSON.stringify(templates));
  }, []);

  const [activeTemplateId, setActiveTemplateIdState] = useState<string | null>(() => {
    return readStorage(StorageKey.ActiveTemplateId) || "template-standard-4";
  });

  const setActiveTemplateId = useCallback((id: string | null) => {
    setActiveTemplateIdState(id);
    writeStorage(StorageKey.ActiveTemplateId, id);
  }, []);

  const saveCurrentAsTemplate = useCallback(
    (name: string, sessionTeams: Team[]) => {
      const newTemplate = buildTemplateFromSession(name, sessionTeams);
      if (!newTemplate) return;

      saveRosterTemplates([...rosterTemplates, newTemplate]);
      setActiveTemplateId(newTemplate.id);
    },
    [rosterTemplates, saveRosterTemplates, setActiveTemplateId]
  );

  const createRosterTemplate = useCallback(
    (name: string, members: Array<{ name: string; color: string; icon?: string }>) => {
      const paletteColors = getDistinctPaletteColors(readStorage(StorageKey.SelectedPalette));
      const newTemplate = buildRosterTemplate(name, members, paletteColors);
      if (!newTemplate) return;

      saveRosterTemplates([...rosterTemplates, newTemplate]);
    },
    [rosterTemplates, saveRosterTemplates]
  );

  const updateRosterTemplate = useCallback(
    (template: TeamRosterTemplate) => {
      saveRosterTemplates(
        rosterTemplates.map((t) => (t.id === template.id ? template : t))
      );
    },
    [rosterTemplates, saveRosterTemplates]
  );

  const deleteRosterTemplate = useCallback(
    (templateId: string) => {
      saveRosterTemplates(rosterTemplates.filter((t) => t.id !== templateId));
      if (activeTemplateId === templateId) {
        setActiveTemplateId(null);
      }
    },
    [rosterTemplates, activeTemplateId, saveRosterTemplates, setActiveTemplateId]
  );

  const exportRostersToJson = useCallback(
    async (sessionTeams: Team[]) => {
      const payload = {
        version: 1,
        exportedAt: Date.now(),
        templates: rosterTemplates,
        activeSession: {
          templateId: activeTemplateId,
          teams: sessionTeams,
        },
      };
      const jsonString = JSON.stringify(payload, null, 2);
      const fileName = `quest_hub_team_rosters_${Date.now()}.json`;
      await exportJsonFile(fileName, jsonString);
    },
    [rosterTemplates, activeTemplateId]
  );

  const importRostersFromJson = useCallback(
    (jsonString: string, saveSessionTeams: (teams: Team[]) => void): boolean => {
      try {
        const validated = validateImportedRostersPayload(JSON.parse(jsonString));
        if (!validated) return false;
        saveRosterTemplates(validated.templates);
        if (validated.activeSession) {
          saveSessionTeams(validated.activeSession.teams);
          if (validated.activeSession.templateId) {
            setActiveTemplateId(validated.activeSession.templateId);
          }
        }
        return true;
      } catch (e) {
        console.error("Failed to import rosters JSON:", e);
        return false;
      }
    },
    [saveRosterTemplates, setActiveTemplateId]
  );

  return {
    rosterTemplates,
    activeTemplateId,
    setActiveTemplateId,
    saveCurrentAsTemplate,
    createRosterTemplate,
    updateRosterTemplate,
    deleteRosterTemplate,
    exportRostersToJson,
    importRostersFromJson,
  };
}
