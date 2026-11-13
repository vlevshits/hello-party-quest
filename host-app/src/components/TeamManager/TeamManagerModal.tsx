import { useState, FormEvent, useRef } from "react";
import {
  Users,
  User,
  Plus,
  Trash2,
  Download,
  Upload,
  RefreshCw,
  Sparkles,
  Save,
  Check,
  RotateCcw,
  Pencil,
  FolderOpen
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StorageKey, TeamManagerTabId } from "@/types/enums";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { getActivePaletteColors } from "../../data/palettes";
import { generateRandomTeamName } from "../../lib/nameGenerator";
import { Language, TranslateFn } from "../../hooks/useI18n";
import { ScoringMode, GameFormat } from "../../types/enums";

interface TeamManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamManager: TeamManagerHook;
  language: Language;
  t: TranslateFn;
}

export function TeamManagerModal({
  isOpen,
  onClose,
  teamManager,
  language,
  t,
}: TeamManagerModalProps) {
  const activePaletteColors = getActivePaletteColors(
    typeof window !== "undefined" ? localStorage.getItem(StorageKey.SelectedPalette) : null
  );
  const [activeTab, setActiveTab] = useState<TeamManagerTabId>(TeamManagerTabId.Session);
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState(activePaletteColors[0] || "#38bdf8");
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [showSaveTemplateForm, setShowSaveTemplateForm] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState("");
  const [editColorValue, setEditColorValue] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotification = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  const handleAddTeam = (e: FormEvent) => {
    e.preventDefault();
    const name = newTeamName.trim() || generateRandomTeamName(language);
    teamManager.addSessionTeam(name, newTeamColor);
    setNewTeamName("");
    // Pick next color sequentially in active palette
    const nextIdx = (activePaletteColors.indexOf(newTeamColor) + 1) % activePaletteColors.length;
    setNewTeamColor(activePaletteColors[nextIdx]);
  };

  const handleGenerateRandomName = () => {
    const random = generateRandomTeamName(language);
    setNewTeamName(random);
  };

  const handleQuickPreset = (count: number) => {
    const generated: string[] = [];
    const usedNames = new Set<string>();

    for (let i = 0; i < count; i++) {
      const name = generateRandomTeamName(language, usedNames);
      usedNames.add(name);
      generated.push(name);
    }

    teamManager.createRosterTemplate(
      `${count} ${t("teamsCount")}`,
      generated.map((name, idx) => ({
        name,
        color: activePaletteColors[idx % activePaletteColors.length],
      }))
    );
    showNotification(t("templateSavedSuccess"));
  };

  const handleSaveCurrentAsTemplate = (e: FormEvent) => {
    e.preventDefault();
    if (!saveTemplateName.trim()) return;
    teamManager.saveCurrentAsTemplate(saveTemplateName);
    setSaveTemplateName("");
    setShowSaveTemplateForm(false);
    showNotification(t("templateSavedSuccess"));
  };

  const handleStartEditTeam = (teamId: string, currentName: string, currentColor: string) => {
    setEditingTeamId(teamId);
    setEditNameValue(currentName);
    setEditColorValue(currentColor);
  };

  const handleSaveEditTeam = (teamId: string) => {
    if (editNameValue.trim()) {
      teamManager.updateSessionTeam(teamId, {
        name: editNameValue.trim(),
        color: editColorValue,
      });
    }
    setEditingTeamId(null);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const success = teamManager.importRostersFromJson(text);
    if (success) {
      showNotification(t("importedSuccess"));
    } else {
      showNotification(t("importedFailed"));
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col bg-zinc-950/95 border-zinc-800/80 backdrop-blur-2xl text-zinc-100 rounded-3xl p-6 shadow-2xl">
        <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight">
                {t("teamsTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-400">
                {t("teamDesc")}
              </DialogDescription>
            </div>
          </div>

          {feedbackMessage && (
            <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30 animate-in fade-in">
              <Check className="w-3 h-3 mr-1" />
              {feedbackMessage}
            </Badge>
          )}
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as TeamManagerTabId)} className="flex-1 flex flex-col min-h-0 mt-3">
          <TabsList className="grid grid-cols-2 bg-zinc-900/60 p-1 h-auto rounded-2xl border border-zinc-800/80 shrink-0">
            <TabsTrigger value={TeamManagerTabId.Session} className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100">
              <Users className="w-3.5 h-3.5 mr-1.5 text-sky-400" />
              {t("activeRoster")} ({teamManager.sessionTeams.length})
            </TabsTrigger>
            <TabsTrigger value={TeamManagerTabId.Templates} className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100">
              <FolderOpen className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
              {t("rosterTemplates")} ({teamManager.rosterTemplates.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: ACTIVE MATCH SESSION */}
          <TabsContent value={TeamManagerTabId.Session} className="flex-1 flex flex-col min-h-0 gap-3 mt-3 overflow-hidden">
            {/* Session Settings: Format, Scoring Mode & Template Loader */}
            <div className="flex flex-col gap-2.5 p-3.5 bg-zinc-900/60 rounded-2xl border border-zinc-800/80 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* 1. Format Selector: Team vs Solo */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-300 whitespace-nowrap">
                    {t("gameFormat")}:
                  </span>
                  <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                    <Button
                      type="button"
                      variant={teamManager.gameFormat === GameFormat.Team ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => teamManager.setGameFormat(GameFormat.Team)}
                      className={`min-h-11 px-3 text-xs rounded-lg gap-1.5 ${teamManager.gameFormat === GameFormat.Team
                        ? "bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold"
                        : "text-zinc-400 hover:text-zinc-200"
                        }`}
                    >
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      {t("teamFormat")}
                    </Button>
                    <Button
                      type="button"
                      variant={teamManager.gameFormat === GameFormat.Solo ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => teamManager.setGameFormat(GameFormat.Solo)}
                      className={`min-h-11 px-3 text-xs rounded-lg gap-1.5 ${teamManager.gameFormat === GameFormat.Solo
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold"
                        : "text-zinc-400 hover:text-zinc-200"
                        }`}
                    >
                      <User className="w-3.5 h-3.5 text-amber-400" />
                      {t("soloFormat")}
                    </Button>
                  </div>
                </div>

                {/* 2. Scoring Mode: Raw vs Grand Prix Tiers */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-300 whitespace-nowrap">
                    {t("scoringMode")}:
                  </span>
                  <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                    <Button
                      type="button"
                      variant={teamManager.scoringMode === ScoringMode.Raw ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => teamManager.setScoringMode(ScoringMode.Raw)}
                      className={`min-h-11 px-3 text-xs rounded-lg ${teamManager.scoringMode === ScoringMode.Raw
                        ? "bg-zinc-800 text-zinc-100 font-bold"
                        : "text-zinc-400 hover:text-zinc-200"
                        }`}
                    >
                      {t("scoringModeRaw")}
                    </Button>
                    <Button
                      type="button"
                      variant={teamManager.scoringMode === ScoringMode.GrandPrixTiers ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => teamManager.setScoringMode(ScoringMode.GrandPrixTiers)}
                      className={`min-h-11 px-3 text-xs rounded-lg ${teamManager.scoringMode === ScoringMode.GrandPrixTiers
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold"
                        : "text-zinc-400 hover:text-zinc-200"
                        }`}
                    >
                      {t("scoringModeGrandPrix")}
                    </Button>
                  </div>
                </div>
              </div>

              {/* 3. Quick Template Loader bar if templates available */}
              {teamManager.rosterTemplates.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/60">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                      {t("loadPreset")}:
                    </span>
                    <select
                      value={teamManager.activeTemplateId || ""}
                      onChange={(e) => {
                        if (e.target.value) {
                          teamManager.loadRosterTemplate(e.target.value);
                          showNotification(t("templateLoadedSuccess"));
                        }
                      }}
                      className="h-7 text-xs font-semibold bg-zinc-950 border border-zinc-800 text-zinc-200 rounded-lg px-2 focus:ring-1 focus:ring-sky-500 cursor-pointer min-w-[180px]"
                    >
                      <option value="" disabled>
                        {t("selectTemplate")}...
                      </option>
                      {teamManager.rosterTemplates.map((template) => {
                        const hasCountInName = template.name.includes("(") && template.name.includes(")");
                        const label = hasCountInName
                          ? template.name
                          : `${template.name} (${template.teams.length})`;
                        return (
                          <option key={template.id} value={template.id}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="text-[11px] font-mono text-zinc-500">
                    {teamManager.scoringMode === ScoringMode.GrandPrixTiers
                      ? t("grandPrixTiersInfo")
                      : t("scoringModeDesc")}
                  </div>
                </div>
              )}
            </div>


            {/* Add Team Toolbar */}
            <form onSubmit={handleAddTeam} className="flex flex-wrap items-center gap-2 p-3 bg-zinc-900/40 rounded-2xl border border-zinc-800/60 shrink-0">

              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <Input
                  type="text"
                  placeholder={t("teamName")}
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  className="h-9 text-xs bg-zinc-900/80 border-zinc-700/60 rounded-xl"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleGenerateRandomName}
                  title={t("generateRandomTeamName")}
                  className="h-9 w-9 shrink-0 rounded-xl border-zinc-700/60 hover:text-sky-400"
                >
                  <Sparkles className="w-4 h-4" />
                </Button>
              </div>

              {/* Color Swatches */}
              <div className="flex items-center gap-1.5 overflow-x-auto p-1 max-w-[240px] scrollbar-none">
                {activePaletteColors.map((c, swatchIdx) => (
                  <button
                    key={`${c}-${swatchIdx}`}
                    type="button"
                    onClick={() => setNewTeamColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full shrink-0 transition-transform cursor-pointer border ${newTeamColor === c ? "scale-110 border-white ring-2 ring-white/40" : "border-black/40 opacity-70 hover:opacity-100"
                      }`}
                  />
                ))}
              </div>

              <Button type="submit" size="sm" className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0">
                <Plus className="w-3.5 h-3.5 mr-1" />
                {t("addTeam")}
              </Button>
            </form>

            {/* Teams Roster List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {teamManager.sessionTeams.length === 0 ? (
                <div className="text-center py-10 text-zinc-500 text-xs font-sans">
                  {t("noBoxesRegistered")}
                </div>
              ) : (
                teamManager.sessionTeams.map((team, idx) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-zinc-900/30 border border-zinc-800/60 hover:border-zinc-700/80 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-mono text-xs text-zinc-500 w-5 text-right shrink-0">
                        #{idx + 1}
                      </span>

                      {editingTeamId === team.id ? (
                        <div className="flex items-center gap-2 flex-1">
                          <Input
                            type="text"
                            value={editNameValue}
                            onChange={(e) => setEditNameValue(e.target.value)}
                            className="h-8 text-xs bg-zinc-900 border-zinc-700 rounded-xl"
                            autoFocus
                          />
                          <div className="flex items-center gap-1">
                            {activePaletteColors.slice(0, 8).map((c, swatchIdx) => (
                              <button
                                key={`${c}-${swatchIdx}`}
                                type="button"
                                onClick={() => setEditColorValue(c)}
                                style={{ backgroundColor: c }}
                                className={`w-5 h-5 rounded-full shrink-0 border ${editColorValue === c ? "scale-110 border-white ring-1 ring-white" : "border-black/40"
                                  }`}
                              />
                            ))}
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="secondary"
                            onClick={() => handleSaveEditTeam(team.id)}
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
                          <span className="font-bold text-sm text-zinc-200 truncate">
                            {team.name}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleStartEditTeam(team.id, team.name, team.color)}
                            className="h-6 w-6 text-zinc-500 hover:text-sky-400"
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Score Adjuster & Delete */}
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
                            onClick={() => teamManager.updateTeamScore(team.id, -1)}
                            className="h-6 w-6 text-zinc-400 hover:text-red-400 rounded-lg text-xs"
                          >
                            -
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => teamManager.updateTeamScore(team.id, 1)}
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
                        onClick={() => teamManager.removeSessionTeam(team.id)}
                        className="h-8 w-8 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Actions Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/80 shrink-0">
              <div className="flex items-center gap-2">
                {showSaveTemplateForm ? (
                  <form onSubmit={handleSaveCurrentAsTemplate} className="flex items-center gap-1.5">
                    <Input
                      type="text"
                      placeholder={t("presetName")}
                      value={saveTemplateName}
                      onChange={(e) => setSaveTemplateName(e.target.value)}
                      className="h-8 text-xs w-48 bg-zinc-900 border-zinc-700 rounded-xl"
                      autoFocus
                    />
                    <Button type="submit" size="sm" className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl">
                      <Save className="w-3 h-3 mr-1" />
                      {t("saveName")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowSaveTemplateForm(false)}
                      className="h-8 px-2 text-xs text-zinc-400 rounded-xl"
                    >
                      {t("cancelBuzzToAssign")}
                    </Button>
                  </form>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSaveTemplateForm(true)}
                    disabled={teamManager.sessionTeams.length === 0}
                    className="h-8 text-xs border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl"
                  >
                    <Save className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                    {t("saveAsPreset")}
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={teamManager.resetAllScores}
                  className="h-8 text-xs text-zinc-400 hover:text-red-400 hover:border-red-500/40 rounded-xl"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                  {t("resetScores")}
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: SAVED ROSTER TEMPLATES */}
          <TabsContent value={TeamManagerTabId.Templates} className="flex-1 flex flex-col min-h-0 gap-4 mt-3 overflow-hidden">
            {/* Quick Generator Bar */}
            <div className="flex items-center justify-between p-3 bg-zinc-900/40 rounded-2xl border border-zinc-800/60 shrink-0">
              <span className="text-xs font-semibold text-zinc-400 font-sans">
                {t("quickPresets")}:
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickPreset(2)}
                  className="h-7 px-2.5 text-[11px] rounded-xl border-zinc-800 hover:text-sky-300"
                >
                  {t("quick2Teams")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickPreset(4)}
                  className="h-7 px-2.5 text-[11px] rounded-xl border-zinc-800 hover:text-emerald-300"
                >
                  {t("quick4Teams")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickPreset(8)}
                  className="h-7 px-2.5 text-[11px] rounded-xl border-zinc-800 hover:text-purple-300"
                >
                  {t("quick8Teams")}
                </Button>
              </div>
            </div>

            {/* Templates List */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
              {teamManager.rosterTemplates.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 text-xs font-sans">
                  {t("noPresetsFound")}
                </div>
              ) : (
                teamManager.rosterTemplates.map((template) => {
                  const isCurrent = teamManager.activeTemplateId === template.id;
                  return (
                    <div
                      key={template.id}
                      className={`flex flex-col md:flex-row md:items-center justify-between p-3.5 rounded-2xl border transition-all gap-3 ${isCurrent
                        ? "bg-sky-950/20 border-sky-500/40 shadow-sm"
                        : "bg-zinc-900/30 border-zinc-800/60 hover:border-zinc-700/80"
                        }`}
                    >
                      <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-zinc-200">
                            {template.name}
                          </h4>
                          {isCurrent && (
                            <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/30 text-[10px] py-0 px-1.5">
                              {t("statusActive")}
                            </Badge>
                          )}
                          <span className="text-[11px] text-zinc-500 font-mono">
                            ({template.teams.length} {t("teamsCount")})
                          </span>
                        </div>

                        {/* Team Color Previews */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {template.teams.map((m) => (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-zinc-900/80 border border-zinc-800 text-[11px] text-zinc-300"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: m.color }}
                              />
                              <span className="truncate max-w-[100px]">{m.name}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                        <Button
                          type="button"
                          variant={isCurrent ? "secondary" : "default"}
                          size="sm"
                          onClick={() => {
                            teamManager.loadRosterTemplate(template.id);
                            showNotification(t("templateLoadedSuccess"));
                          }}
                          className={`h-8 px-3 text-xs font-semibold rounded-xl ${isCurrent
                            ? "bg-zinc-800 text-sky-300 border border-sky-500/30"
                            : "bg-sky-600 hover:bg-sky-500 text-white"
                            }`}
                        >
                          <RefreshCw className="w-3 h-3 mr-1.5" />
                          {t("loadPreset")}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => teamManager.deleteRosterTemplate(template.id)}
                          className="h-8 w-8 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Export / Import Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-zinc-800/80 shrink-0">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileInputChange}
                accept=".json"
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 text-xs border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl"
                >
                  <Upload className="w-3.5 h-3.5 mr-1.5 text-sky-400" />
                  {t("importPresets")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => teamManager.exportRostersToJson()}
                  className="h-8 text-xs border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
                  {t("exportPresets")}
                </Button>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-8 px-4 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
              >
                {t("close")}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
