import { useState, FormEvent } from "react";
import { Trash2, Check, X, Pencil } from "lucide-react";
import { GlassCardHeader, StatusBadge, Button, Input, Badge, Select } from "@/components/ui";
import { isLightHexColor } from "@/data/palettes";
import { ButtonAssignmentMode } from "../../types/enums";
import { Team } from "../../types/team";
import { useT } from "../../contexts/I18nContext";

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
  assignmentMode = ButtonAssignmentMode.DirectEmulation,
  assignedTeam = null,
  sessionTeams = [],
  onAssignTeam,
  isBuzzToAssignTarget = false,
}: DeviceCardHeaderProps) {
  const t = useT();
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
    <GlassCardHeader
      className={`${isDedicated ? "flex-col items-stretch gap-2.5" : ""} ${
        isBuzzToAssignTarget ? "border-amber-500/50 bg-amber-500/5" : ""
      }`.trim()}
    >
      <div className="flex items-center justify-between gap-2 w-full min-w-0">
        <div className="flex flex-col gap-1 flex-1 min-w-0">
          {/* Title row with Ordinal Number & Edit button */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Ordinal Badge synchronized with assigned team color */}
            <Badge
              variant="outline"
              className={`px-2 py-0.5 rounded-lg font-mono font-bold text-xs shrink-0 shadow-sm transition-all ${
                assignedTeam?.color
                  ? isLightHexColor(assignedTeam.color)
                    ? "text-zinc-950 border-black/20"
                    : "text-white border-white/20"
                  : "text-sky-700 dark:text-sky-400 border-border/80"
              }`}
              style={
                assignedTeam?.color
                  ? {
                    backgroundColor: assignedTeam.color,
                  }
                  : undefined
              }
              title={`${t("ordinalPrefix")}${ordinal}`}
            >
              {t("ordinalPrefix")}
              {ordinal}
            </Badge>

            {isDedicated ? (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {assignedTeam && (
                  <div
                    className="w-3 h-3 rounded-full border border-white/30 shrink-0 shadow-sm transition-all"
                    style={{
                      backgroundColor: assignedTeam.color,
                      boxShadow: `0 0 8px ${assignedTeam.color}80`,
                    }}
                    title={assignedTeam.name}
                  />
                )}
                <span className="text-[11px] font-mono text-muted-foreground truncate">
                  {t("receiverId")} <span className="text-foreground font-bold">{boxId}</span>
                </span>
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
                  className="min-h-11 px-2.5 py-1 text-xs font-semibold rounded-xl"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="icon"
                  className="shrink-0 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20"
                  title={t("saveName")}
                  aria-label={t("saveName")}
                >
                  <Check className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleCancelName}
                  className="shrink-0"
                  title={t("cancelEdit")}
                  aria-label={t("cancelEdit")}
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </form>
            ) : (
              /* Neutral Hardware Button Name (SHARED / SOLO) */
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <h3 className="font-semibold text-foreground text-sm truncate" title={displayName}>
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
                    className="text-muted-foreground hover:text-sky-700 dark:hover:text-sky-400"
                    title={t("editName")}
                    aria-label={t("editName")}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                )}
                {assignedColor && (
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/40 shrink-0 shadow-sm animate-in zoom-in duration-200"
                    style={{ backgroundColor: assignedColor, boxShadow: `0 0 8px ${assignedColor}` }}
                    title={`${t("roundColor")}: ${assignedColor}`}
                  />
                )}
              </div>
            )}
          </div>

          {/* Subtitle row with Receiver Hardware ID (non-dedicated modes) */}
          {!isDedicated && (
            <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
              <span className="flex items-center gap-1">
                <span>{t("receiverId")}</span>
                <span className="text-foreground/80 font-bold">{boxId}</span>
              </span>
            </div>
          )}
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
              className="shrink-0"
              title={t("deleteDevice")}
            >
              <Check className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowConfirm(false)}
              className="shrink-0"
              title={t("cancel")}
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
            className="text-muted-foreground hover:text-red-700 dark:hover:text-red-400 hover:bg-red-500/10 dark:hover:bg-red-500/15"
            title={t("deleteDevice")}
            aria-label={t("deleteDevice")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>
      </div>

      {isDedicated && (
        <Select
          wrapperClassName="w-full"
          value={assignedTeam?.id || ""}
          aria-label={t("unassignedBox")}
          onChange={(e) => {
            const newTeamId = e.target.value || null;
            if (onAssignTeam) {
              onAssignTeam(boxId, newTeamId);
            }
            if (newTeamId) {
              const matchedTeam = sessionTeams.find((team) => team.id === newTeamId);
              if (matchedTeam && onColorChange) {
                onColorChange(boxId, matchedTeam.color);
              }
            }
          }}
          className={`text-xs font-bold rounded-xl ${assignedTeam
              ? "bg-card text-foreground border-border shadow-sm"
              : "bg-muted/50 text-muted-foreground border-dashed border-border"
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
        </Select>
      )}
    </GlassCardHeader>
  );
}
