import { useState, FormEvent } from "react";
import { Trash2, Check, X, Pencil } from "lucide-react";
import { GlassCardHeader } from "../ui/card/glass-card";
import { StatusBadge } from "../ui/display/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ButtonAssignmentMode } from "../../types/enums";
import { Team } from "../../types/team";

interface DeviceCardHeaderProps {
  displayName: string;
  boxId: number;
  ordinal: number;
  isWinner: boolean;
  isSuccess: boolean;
  assignedColor?: string;
  onUnregister: (boxId: number) => void;
  onRenameBox?: (boxId: number, newName: string) => void;
  onColorChange?: (boxId: number, hexColor: string) => void;
  t: (key: any) => string;
  assignmentMode?: ButtonAssignmentMode;
  assignedTeam?: Team | null;
  sessionTeams?: Team[];
  onAssignTeam?: (boxId: number, teamId: string | null) => void;
  isBuzzToAssignTarget?: boolean;
}

export function DeviceCardHeader({
  displayName,
  boxId,
  ordinal,
  isWinner,
  isSuccess,
  assignedColor,
  onUnregister,
  onRenameBox,
  onColorChange,
  t,
  assignmentMode = ButtonAssignmentMode.DirectEmulation,
  assignedTeam = null,
  sessionTeams = [],
  onAssignTeam,
  isBuzzToAssignTarget = false,
}: DeviceCardHeaderProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(displayName);

  const handleSaveName = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = editValue.trim();
    if (trimmed && onRenameBox) {
      onRenameBox(boxId, trimmed);
    } else {
      setEditValue(displayName);
    }
    setIsEditing(false);
  };

  const handleCancelName = () => {
    setEditValue(displayName);
    setIsEditing(false);
  };

  const isDedicated = assignmentMode === ButtonAssignmentMode.DedicatedPerTeam;

  return (
    <GlassCardHeader className={isBuzzToAssignTarget ? "border-amber-500/50 bg-amber-500/5" : undefined}>
      <div className="flex flex-col gap-1.5 flex-1 min-w-0 pr-2">
        {/* Title row with Ordinal Number & Edit button */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Ordinal Badge synchronized with assigned team color */}
          <Badge
            variant="outline"
            className={`px-2 py-0.5 rounded-lg font-mono font-bold text-xs shrink-0 shadow-sm transition-all ${
              !assignedTeam?.color ? "text-sky-400 border-border/80" : ""
            }`}
            style={
              assignedTeam?.color
                ? {
                    color: assignedTeam.color,
                    borderColor: `${assignedTeam.color}66`,
                    backgroundColor: `${assignedTeam.color}15`,
                  }
                : undefined
            }
            title={`${t("ordinalPrefix")}${ordinal}`}
          >
            {t("ordinalPrefix")}{ordinal}
          </Badge>

          {isDedicated ? (
            /* DEDICATED PER TEAM: Team Selector Dropdown */
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <select
                value={assignedTeam?.id || ""}
                onChange={(e) => {
                  const newTeamId = e.target.value || null;
                  if (onAssignTeam) {
                    onAssignTeam(boxId, newTeamId);
                  }
                  if (newTeamId) {
                    const matchedTeam = sessionTeams.find((t) => t.id === newTeamId);
                    if (matchedTeam && onColorChange) {
                      onColorChange(boxId, matchedTeam.color);
                    }
                  }
                }}
                className={`h-7 text-xs font-bold rounded-lg px-2 border focus:ring-1 focus:ring-sky-500 cursor-pointer flex-1 min-w-0 truncate transition-all ${
                  assignedTeam
                    ? "bg-zinc-900/90 text-zinc-100 border-zinc-700 shadow-sm"
                    : "bg-zinc-950/70 text-zinc-500 border-dashed border-zinc-800"
                }`}
                style={{
                  borderColor: assignedTeam ? `${assignedTeam.color}80` : undefined,
                }}
              >
                <option value="">-- {t("unassignedBox")} --</option>
                {sessionTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>

              {assignedTeam && (
                <div
                  className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0 shadow-sm transition-all"
                  style={{
                    backgroundColor: assignedTeam.color,
                    boxShadow: `0 0 8px ${assignedTeam.color}80`,
                  }}
                  title={assignedTeam.name}
                />
              )}
            </div>
          ) : isEditing ? (
            /* Editing Custom Box Name */
            <form onSubmit={handleSaveName} className="flex items-center gap-1 min-w-0 flex-1">
              <Input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") handleCancelName();
                }}
                autoFocus
                className="h-7 px-2 py-1 text-xs font-semibold"
              />
              <Button
                type="submit"
                variant="secondary"
                size="icon"
                className="h-7 w-7 shrink-0 text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20"
                title={t("saveName")}
              >
                <Check className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleCancelName}
                className="h-7 w-7 shrink-0"
                title={t("cancelEdit")}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </form>
          ) : (
            /* Neutral Hardware Button Name (SHARED / SOLO) */
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <h3 className="font-semibold text-zinc-200 text-sm truncate" title={displayName}>
                {displayName}
              </h3>
              {onRenameBox && assignmentMode === ButtonAssignmentMode.DirectEmulation && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditValue(displayName);
                    setIsEditing(true);
                  }}
                  className="h-6 w-6 text-muted-foreground hover:text-sky-400"
                  title={t("editName")}
                >
                  <Pencil className="w-3 h-3" />
                </Button>
              )}
              {assignedColor && (
                <div
                  className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0 shadow-sm animate-in zoom-in duration-200"
                  style={{ backgroundColor: assignedColor, boxShadow: `0 0 8px ${assignedColor}` }}
                  title={`Round Color: ${assignedColor}`}
                />
              )}
            </div>
          )}
        </div>

        {/* Subtitle row with Receiver Hardware ID (duplicate team name removed) */}
        <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
          <span className="flex items-center gap-1">
            <span>{t("receiverId")}</span>
            <span className="text-zinc-400 font-bold">{boxId}</span>
          </span>
        </div>
      </div>

      {/* Badges & Action Buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        {isWinner && <StatusBadge variant="winner" label={t("winnerLabel")} pulse />}
        {isSuccess && <StatusBadge variant="success" label={t("statusSuccess")} />}

        {showConfirm ? (
          <div className="flex items-center gap-1 animate-in fade-in duration-200">
            <Button
              type="button"
              variant="destructive"
              size="icon"
              onClick={() => {
                onUnregister(boxId);
                setShowConfirm(false);
              }}
              className="h-7 w-7 shrink-0"
              title="Confirm Delete"
            >
              <Check className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowConfirm(false)}
              className="h-7 w-7 shrink-0"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowConfirm(true)}
            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            title={t("deleteDevice")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>
    </GlassCardHeader>
  );
}
