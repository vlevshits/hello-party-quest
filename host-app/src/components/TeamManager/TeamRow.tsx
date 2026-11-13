import { memo, useEffect, useRef } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";
import type { Team } from "@/types/team";

interface TeamRowProps {
  team: Team;
  index: number;
  isEditing: boolean;
  editNameValue: string;
  editColorValue: string;
  paletteColors: string[];
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onEditNameChange: (name: string) => void;
  onEditColorChange: (color: string) => void;
  onUpdateScore: (delta: number) => void;
  onRemove: () => void;
}

export const TeamRow = memo(function TeamRow({
  team,
  index,
  isEditing,
  editNameValue,
  editColorValue,
  paletteColors,
  onStartEdit,
  onSaveEdit,
  onEditNameChange,
  onEditColorChange,
  onUpdateScore,
  onRemove,
}: TeamRowProps) {
  const { t } = useI18n();
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      editInputRef.current?.focus();
    }
  }, [isEditing]);

  return (
    <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-900/30 border border-zinc-800/60 hover:border-zinc-700/80 transition-all">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span className="font-mono text-xs text-zinc-500 w-5 text-right shrink-0">
          #{index + 1}
        </span>

        {isEditing ? (
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <Input
              ref={editInputRef}
              type="text"
              aria-label={t("teamName")}
              value={editNameValue}
              onChange={(e) => onEditNameChange(e.target.value)}
              className="h-8 min-w-[140px] flex-1 text-xs bg-zinc-900 border-zinc-700 rounded-xl"
            />
            <div className="flex flex-wrap items-center gap-0.5">
              {paletteColors.slice(0, 8).map((c, swatchIdx) => (
                <Button
                  key={`${c}-${swatchIdx}`}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${t("teamColor")} ${c}`}
                  aria-pressed={editColorValue === c}
                  onClick={() => onEditColorChange(c)}
                  className="min-h-11 min-w-11 p-0 rounded-full hover:bg-zinc-800/40 shrink-0"
                >
                  <span
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full block border ${
                      editColorValue === c
                        ? "scale-110 border-white ring-1 ring-white"
                        : "border-black/40"
                    }`}
                  />
                </Button>
              ))}
            </div>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label={t("saveName")}
              onClick={onSaveEdit}
              className="h-8 w-8 text-emerald-400"
            >
              <Check className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className="w-4 h-4 rounded-full border border-white/30 shrink-0 shadow-sm"
              style={{ backgroundColor: team.color, boxShadow: `0 0 8px ${team.color}60` }}
            />
            <span className="font-bold text-sm text-zinc-200 truncate">{team.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`${t("editTeam")} ${team.name}`}
              onClick={onStartEdit}
              className="h-6 w-6 text-zinc-500 hover:text-sky-400"
            >
              <Pencil className="w-3 h-3" />
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0 ml-3">
        <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl px-2 py-1 gap-2">
          <span className="text-[10px] text-zinc-500 uppercase font-mono">{t("score")}</span>
          <span className="font-mono font-extrabold text-sm text-sky-400 min-w-[28px] text-center">
            {team.score}
          </span>
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`${t("decreaseScore")} ${team.name}`}
              onClick={() => onUpdateScore(-1)}
              className="h-6 w-6 text-zinc-400 hover:text-red-400 rounded-lg text-xs"
            >
              -
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`${t("increaseScore")} ${team.name}`}
              onClick={() => onUpdateScore(1)}
              className="h-6 w-6 text-zinc-400 hover:text-emerald-400 rounded-lg text-xs"
            >
              +
            </Button>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`${t("deleteTeam")} ${team.name}`}
          onClick={onRemove}
          className="h-8 w-8 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
});
