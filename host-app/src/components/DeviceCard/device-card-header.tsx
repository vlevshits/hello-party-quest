import { useState, FormEvent } from "react";
import { Trash2, Check, X, Pencil } from "lucide-react";
import { GlassCardHeader } from "../ui/card/glass-card";
import { StatusBadge } from "../ui/display/status-badge";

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
          <span
            className="px-2 py-0.5 rounded-lg bg-zinc-800/90 border border-zinc-700/80 font-mono font-bold text-xs text-sky-400 shrink-0 shadow-sm"
            title={`${t("ordinalPrefix")}${ordinal}`}
          >
            {t("ordinalPrefix")}{ordinal}
          </span>

          {isEditing ? (
            <form onSubmit={handleSaveName} className="flex items-center gap-1 min-w-0 flex-1">
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") handleCancelName();
                }}
                autoFocus
                className="w-full bg-zinc-950 border border-sky-500/60 rounded-lg px-2 py-1 text-xs text-zinc-100 focus:outline-none focus:ring-1 focus:ring-sky-500 font-semibold"
              />
              <button
                type="submit"
                className="w-7 h-7 shrink-0 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/40 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
                title={t("saveName")}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCancelName}
                className="w-7 h-7 shrink-0 rounded-lg bg-zinc-800 hover:bg-zinc-700/80 text-zinc-400 hover:text-zinc-200 border border-zinc-700 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
                title={t("cancelEdit")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <h3 className="font-semibold text-zinc-200 text-sm truncate" title={displayName}>
                {displayName}
              </h3>
              {onRenameBox && (
                <button
                  type="button"
                  onClick={() => {
                    setEditValue(displayName);
                    setIsEditing(true);
                  }}
                  className="p-1 text-zinc-500 hover:text-sky-400 hover:bg-zinc-800/60 rounded transition-all cursor-pointer opacity-70 hover:opacity-100 shrink-0"
                  title={t("editName")}
                >
                  <Pencil className="w-3 h-3" />
                </button>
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
        <span className="font-mono text-[10px] text-zinc-500 flex items-center gap-1">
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
            <button
              type="button"
              onClick={() => {
                onUnregister(boxId);
                setShowConfirm(false);
              }}
              className="w-7 h-7 shrink-0 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/40 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
              title="Confirm Delete"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowConfirm(false)}
              className="w-7 h-7 shrink-0 rounded-lg bg-zinc-800 hover:bg-zinc-700/80 text-zinc-400 hover:text-zinc-200 border border-zinc-700 flex items-center justify-center transition-all hover:scale-[1.05] active:scale-[0.95] cursor-pointer"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="p-1 rounded hover:bg-red-950/40 hover:text-red-400 text-zinc-500 hover:scale-[1.05] active:scale-[0.95] transition-all cursor-pointer"
            title={t("deleteDevice")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </GlassCardHeader>
  );
}
