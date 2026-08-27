import { useState, FormEvent } from "react";
import { Trash2, Check, X, Pencil } from "lucide-react";
import { GlassCardHeader } from "../ui/card/glass-card";
import { StatusBadge } from "../ui/display/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface DeviceCardHeaderProps {
  displayName: string;
  boxId: number;
  ordinal: number;
  isWinner: boolean;
  isSuccess: boolean;
  assignedColor?: string;
  onUnregister: (boxId: number) => void;
  onRenameBox?: (boxId: number, newName: string) => void;
  t: (key: any) => string;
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
  t,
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

  return (
    <GlassCardHeader>
      <div className="flex flex-col gap-1.5 flex-1 min-w-0 pr-2">
        {/* Title row with Ordinal Number & Edit button */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Ordinal Badge */}
          <Badge
            variant="outline"
            className="px-2 py-0.5 rounded-lg border-border/80 font-mono font-bold text-xs text-sky-400 shrink-0 shadow-sm"
            title={`${t("ordinalPrefix")}${ordinal}`}
          >
            {t("ordinalPrefix")}{ordinal}
          </Badge>

          {isEditing ? (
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
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <h3 className="font-semibold text-zinc-200 text-sm truncate" title={displayName}>
                {displayName}
              </h3>
              {onRenameBox && (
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

        {/* Subtitle row with Receiver Hardware ID */}
        <span className="font-mono text-[10px] text-muted-foreground flex items-center gap-1">
          <span>{t("receiverId")}</span>
          <span className="text-zinc-400 font-bold">{boxId}</span>
        </span>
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
