import { FormEvent } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";

interface TeamFormProps {
  newTeamName: string;
  newTeamColor: string;
  paletteColors: string[];
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onGenerateRandomName: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function TeamForm({
  newTeamName,
  newTeamColor,
  paletteColors,
  onNameChange,
  onColorChange,
  onGenerateRandomName,
  onSubmit,
}: TeamFormProps) {
  const { t } = useI18n();

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-wrap items-center gap-2 p-3 bg-zinc-900/40 rounded-2xl border border-zinc-800/60 shrink-0"
    >
      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
        <Input
          type="text"
          aria-label={t("teamName")}
          placeholder={t("teamName")}
          value={newTeamName}
          onChange={(e) => onNameChange(e.target.value)}
          className="h-9 text-xs bg-zinc-900/80 border-zinc-700/60 rounded-xl"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onGenerateRandomName}
          aria-label={t("generateRandomTeamName")}
          title={t("generateRandomTeamName")}
          className="h-9 w-9 shrink-0 rounded-xl border-zinc-700/60 hover:text-sky-400"
        >
          <Sparkles className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex items-center gap-0.5 overflow-x-auto p-1 max-w-[240px] scrollbar-none">
        {paletteColors.map((c, swatchIdx) => (
          <Button
            key={`${c}-${swatchIdx}`}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${t("teamColor")} ${c}`}
            aria-pressed={newTeamColor === c}
            onClick={() => onColorChange(c)}
            className="min-h-11 min-w-11 p-0 rounded-full hover:bg-zinc-800/40 shrink-0"
          >
            <span
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full block transition-transform border ${
                newTeamColor === c
                  ? "scale-110 border-white ring-2 ring-white/40"
                  : "border-black/40 opacity-70 hover:opacity-100"
              }`}
            />
          </Button>
        ))}
      </div>

      <Button
        type="submit"
        size="sm"
        className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
      >
        <Plus className="w-3.5 h-3.5 mr-1" />
        {t("addTeam")}
      </Button>
    </form>
  );
}
