import { useCallback, useRef, useState } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "../infra/useAsyncAction";
import { readStorage, writeStorage } from "../../lib/storage";
import { ButtonBox } from "../../modes/types";
import { serialReceiver } from "../../services/serialReceiver";
import { StorageKey } from "../../types/enums";
import { Team } from "../../types/team";
import {
  getTeamForBoxFromList,
  pruneTeamFromAssignments,
  resolveAutoAssignBoxes,
  resolveBoxAssignment,
} from "./teamReducers";

function loadInitialBoxAssignments(): Record<number, string> {
  const saved = readStorage(StorageKey.BoxAssignments);
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<number, string>;
      }
    } catch (e) {
      console.error("Failed to parse box assignments:", e);
    }
  }
  return {};
}

export function useBoxAssignments(sessionTeams: Team[]) {
  const t = useT();
  const { toast } = useToast();
  const [boxAssignments, setBoxAssignmentsState] = useState<Record<number, string>>(
    loadInitialBoxAssignments
  );
  const [buzzToAssignTeamId, setBuzzToAssignTeamId] = useState<string | null>(null);

  const { run: sendBoxHexColor } = useAsyncAction(
    async (boxId: number, color: string) => {
      await serialReceiver.setHexColor(boxId, color);
    },
    {
      errorMessage: "Failed to sync team color to button box:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  const connectedBoxesRef = useRef<ButtonBox[]>([]);
  const setConnectedBoxes = useCallback((boxes: ButtonBox[]) => {
    connectedBoxesRef.current = boxes;
  }, []);

  const onBoxColorChangeRef = useRef<((boxId: number, color: string) => void) | undefined>(
    undefined
  );
  const setOnBoxColorChange = useCallback((cb: (boxId: number, color: string) => void) => {
    onBoxColorChangeRef.current = cb;
  }, []);

  const saveBoxAssignments = useCallback((assignments: Record<number, string>) => {
    setBoxAssignmentsState(assignments);
    writeStorage(StorageKey.BoxAssignments, JSON.stringify(assignments));
  }, []);

  const resetBoxAssignmentsStorage = useCallback(() => {
    setBoxAssignmentsState({});
    writeStorage(StorageKey.BoxAssignments, null);
  }, []);

  const assignBoxToTeam = useCallback(
    (boxId: number, teamId: string | null) => {
      const { nextAssignments, colorUpdates } = resolveBoxAssignment(
        boxAssignments,
        boxId,
        teamId,
        connectedBoxesRef.current,
        sessionTeams
      );

      for (const update of colorUpdates) {
        sendBoxHexColor(update.boxId, update.color);
        onBoxColorChangeRef.current?.(update.boxId, update.color);
      }

      saveBoxAssignments(nextAssignments);
    },
    [boxAssignments, sessionTeams, saveBoxAssignments, sendBoxHexColor]
  );

  const autoAssignBoxes = useCallback(
    async (boxes: ButtonBox[]) => {
      const { nextAssignments, colorUpdates } = resolveAutoAssignBoxes(boxes, sessionTeams);

      for (const update of colorUpdates) {
        await sendBoxHexColor(update.boxId, update.color);
        onBoxColorChangeRef.current?.(update.boxId, update.color);
      }

      saveBoxAssignments(nextAssignments);
    },
    [sessionTeams, saveBoxAssignments, sendBoxHexColor]
  );

  const clearBoxAssignments = useCallback(() => {
    saveBoxAssignments({});
  }, [saveBoxAssignments]);

  const removeTeamAssignments = useCallback(
    (teamId: string) => {
      saveBoxAssignments(pruneTeamFromAssignments(boxAssignments, teamId));
    },
    [boxAssignments, saveBoxAssignments]
  );

  const handleBoxPressedForAssignment = useCallback(
    (boxId: number): boolean => {
      if (!buzzToAssignTeamId) return false;
      assignBoxToTeam(boxId, buzzToAssignTeamId);
      setBuzzToAssignTeamId(null);
      return true;
    },
    [buzzToAssignTeamId, assignBoxToTeam]
  );

  const getTeamForBox = useCallback(
    (boxId: number): Team | null => {
      return getTeamForBoxFromList(boxAssignments, sessionTeams, boxId);
    },
    [boxAssignments, sessionTeams]
  );

  return {
    boxAssignments,
    buzzToAssignTeamId,
    setBuzzToAssignTeamId,
    setConnectedBoxes,
    setOnBoxColorChange,
    assignBoxToTeam,
    autoAssignBoxes,
    clearBoxAssignments,
    resetBoxAssignmentsStorage,
    removeTeamAssignments,
    handleBoxPressedForAssignment,
    getTeamForBox,
  };
}
