import { FormEvent } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button, ColorSwatchPicker, Input } from "@/components/ui";
import { useI18n } from "@/hooks/useI18n";

interface TeamFormProps {
  newTeamName: string;
  newTeamColor: string;
  paletteColors: string[];
  usedColors?: string[];
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onGenerateRandomName: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function TeamForm({
  newTeamName,
  newTeamColor,
  paletteColors,
  usedColors,
  onNameChange,
  onColorChange,
  onGenerateRandomName,
  onSubmit,
}: TeamFormProps) {
  const { t } = useI18n();

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-wrap items-center gap-2 p-3 bg-muted/40 dark:bg-zinc-900/40 rounded-2xl border border-border/60 shrink-0"
    >
      <div className="flex items-center gap-2 flex-1 min-w-[220px]">
        <ColorSwatchPicker
          value={newTeamColor}
          colors={paletteColors}
          usedColors={usedColors}
          onChange={onColorChange}
          label={t("teamColor")}
          customColorLabel={t("customColor")}
          usedLabel={t("colorInUse")}
        />
        <Input
          type="text"
          aria-label={t("teamName")}
          placeholder={t("teamName")}
          value={newTeamName}
          onChange={(e) => onNameChange(e.target.value)}
          className="h-11 text-xs bg-card dark:bg-zinc-900/80 border-input rounded-xl"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onGenerateRandomName}
          aria-label={t("generateRandomTeamName")}
          title={t("generateRandomTeamName")}
          className="shrink-0 rounded-xl border-border hover:text-sky-700 dark:hover:text-sky-400"
        >
          <Sparkles className="w-4 h-4" />
        </Button>
      </div>

      <Button
        type="submit"
        size="sm"
        className="px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
      >
        <Plus className="w-3.5 h-3.5" />
        {t("addTeam")}
      </Button>
    </form>
  );
}
