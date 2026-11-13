import React, { useState, useRef } from "react";
import {
  Film,
  Plus,
  Trash2,
  Sparkles,
  Download,
  Upload,
  Edit3,
  Check,
  AlertCircle,
  FolderHeart,
  ChevronDown,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ManagerTabId } from "@/types/enums";
import { MovieItem, MovieCategory, MovieCategoryValue, MovieList, getBilingualText } from "../../modes/types";
import { Language, TranslateFn } from "../../hooks/useI18n";

export { getBilingualText } from "../../modes/types";

interface MovieManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  movies: MovieItem[];
  customLists: MovieList[];
  onAddMovie: (movie: Omit<MovieItem, "id">) => void;
  onUpdateMovie: (movie: MovieItem) => void;
  onRemoveMovie: (id: string) => void;
  onCreateCustomList: (name: string, movieIds: string[], name_ru?: string) => void;
  onUpdateCustomList: (list: MovieList) => void;
  onDeleteCustomList: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonString: string) => boolean;
  t: TranslateFn;
  language: Language;
}

export function MovieManagerModal({
  isOpen,
  onClose,
  movies,
  customLists = [],
  onAddMovie,
  onUpdateMovie,
  onRemoveMovie,
  onCreateCustomList,
  onUpdateCustomList,
  onDeleteCustomList,
  onExportJson,
  onImportJson,
  t,
  language,
}: MovieManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<string>(ManagerTabId.Movies);
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Form expansion visibility states
  const [isAddMovieOpen, setIsAddMovieOpen] = useState(false);
  const [isAddListOpen, setIsAddListOpen] = useState(false);

  // Movie Form states
  const [titleEn, setTitleEn] = useState("");
  const [titleRu, setTitleRu] = useState("");
  const [categoryEn, setCategoryEn] = useState("");
  const [categoryRu, setCategoryRu] = useState("");
  const [mediaType, setMediaType] = useState<MovieCategory>(MovieCategory.Movie);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [emojisInput, setEmojisInput] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descRu, setDescRu] = useState("");

  // Playlist Form states
  const [listNameEn, setListNameEn] = useState("");
  const [listNameRu, setListNameRu] = useState("");
  const [selectedMovieIds, setSelectedMovieIds] = useState<string[]>([]);

  const showFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback(null), 3500);
  };

  const resetMovieForm = () => {
    setEditingMovieId(null);
    setIsAddMovieOpen(false);
    setTitleEn("");
    setTitleRu("");
    setCategoryEn("");
    setCategoryRu("");
    setMediaType(MovieCategory.Movie);
    setYear(new Date().getFullYear());
    setEmojisInput("");
    setDescEn("");
    setDescRu("");
  };

  const resetListForm = () => {
    setEditingListId(null);
    setIsAddListOpen(false);
    setListNameEn("");
    setListNameRu("");
    setSelectedMovieIds([]);
  };

  const handleEditMovieClick = (movie: MovieItem) => {
    setEditingMovieId(movie.id);
    setIsAddMovieOpen(true);
    setTitleEn(movie.title_en || movie.title);
    setTitleRu(movie.title_ru || movie.title);
    setCategoryEn(movie.category || "");
    setCategoryRu(movie.category_ru || movie.category || "");
    setMediaType(
      movie.type === MovieCategory.Series
        ? MovieCategory.Series
        : movie.type === MovieCategory.Cartoon
          ? MovieCategory.Cartoon
          : MovieCategory.Movie
    );
    setYear(movie.year || new Date().getFullYear());
    setEmojisInput((movie.emojis || []).join(" "));
    setDescEn(movie.description_en || "");
    setDescRu(movie.description_ru || "");
  };

  const handleEditListClick = (list: MovieList) => {
    setEditingListId(list.id);
    setIsAddListOpen(true);
    setListNameEn(list.name);
    setListNameRu(list.name_ru || list.name);
    setSelectedMovieIds(list.movieIds || []);
  };

  const handleMovieSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!titleEn.trim() && !titleRu.trim()) || !emojisInput.trim()) return;

    const emojiList = emojisInput
      .trim()
      .split(/\s+/)
      .filter((s) => s.length > 0);

    const mainTitle = titleEn.trim() || titleRu.trim();
    const mainCategory = categoryEn.trim() || categoryRu.trim() || t("newCategoryDefault");

    if (editingMovieId) {
      onUpdateMovie({
        id: editingMovieId,
        title: mainTitle,
        title_en: titleEn.trim() || mainTitle,
        title_ru: titleRu.trim() || mainTitle,
        category: mainCategory,
        category_ru: categoryRu.trim() || mainCategory,
        type: mediaType,
        year: Number(year) || new Date().getFullYear(),
        emojis: emojiList,
        description_en: descEn.trim() || undefined,
        description_ru: descRu.trim() || undefined,
      });
    } else {
      onAddMovie({
        title: mainTitle,
        title_en: titleEn.trim() || mainTitle,
        title_ru: titleRu.trim() || mainTitle,
        category: mainCategory,
        category_ru: categoryRu.trim() || mainCategory,
        type: mediaType,
        year: Number(year) || new Date().getFullYear(),
        emojis: emojiList,
        description_en: descEn.trim() || undefined,
        description_ru: descRu.trim() || undefined,
      });
    }

    resetMovieForm();
  };

  const handleListSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listNameEn.trim() && !listNameRu.trim()) return;

    const name = listNameEn.trim() || listNameRu.trim();
    const nameRu = listNameRu.trim() || name;

    if (editingListId) {
      onUpdateCustomList({
        id: editingListId,
        name,
        name_ru: nameRu,
        movieIds: selectedMovieIds,
      });
    } else {
      onCreateCustomList(name, selectedMovieIds, nameRu);
    }

    resetListForm();
  };

  const toggleMovieInList = (id: string) => {
    setSelectedMovieIds((prev) =>
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportJson(content);
        if (success) {
          showFeedback(t("importSuccess"), false);
        } else {
          showFeedback(t("importFailed"), true);
        }
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  const getMediaTypeLabel = (type?: MovieCategoryValue) => {
    if (type === MovieCategory.Series) return t("catSeries");
    if (type === MovieCategory.Cartoon) return t("catCartoons");
    return t("catMovies");
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] bg-zinc-950 border-border/80 p-6 flex flex-col overflow-hidden sm:rounded-3xl shadow-2xl">
        {/* Modal Header */}
        <DialogHeader className="pb-3 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Film className="w-5 h-5" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base font-bold text-zinc-100 flex items-center gap-2">
                  {t("manageMovies")}
                  <Badge variant="outline" className="text-[10px] border-rose-500/30 text-rose-400">
                    {movies.length} {t("moviesTab")}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {t("moviesDescription")}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 pr-6">
              {feedback && (
                <Badge
                  variant="outline"
                  className={`text-xs animate-in fade-in ${feedback.isError
                    ? "bg-red-500/10 text-red-400 border-red-500/30"
                    : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    }`}
                >
                  {feedback.isError ? (
                    <AlertCircle className="w-3 h-3 mr-1" />
                  ) : (
                    <Check className="w-3 h-3 mr-1" />
                  )}
                  {feedback.text}
                </Badge>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={onExportJson}
                className="gap-1.5 text-xs text-zinc-300 hover:text-white"
              >
                <Download className="w-3.5 h-3.5 text-rose-400" />
                <span>{t("exportMovies")}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs text-zinc-300 hover:text-white"
              >
                <Upload className="w-3.5 h-3.5 text-rose-400" />
                <span>{t("importMovies")}</span>
              </Button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".json"
                className="hidden"
              />
            </div>
          </div>
        </DialogHeader>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val);
            resetMovieForm();
            resetListForm();
          }}
          className="flex-1 flex flex-col overflow-hidden pt-2"
        >
          <TabsList className="self-start mb-3 h-auto p-1">
            <TabsTrigger value={ManagerTabId.Movies} className="min-h-11 gap-1.5 text-xs">
              <Film className="w-3.5 h-3.5" />
              <span>{t("moviesTab")}</span>
              <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {movies.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value={ManagerTabId.Lists} className="min-h-11 gap-1.5 text-xs">
              <FolderHeart className="w-3.5 h-3.5" />
              <span>{t("listsTab")}</span>
              <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {customLists.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: MOVIES LIBRARY */}
          <TabsContent value={ManagerTabId.Movies} className="flex-1 flex flex-col overflow-hidden m-0">
            {/* Add Movie Trigger Button */}
            {!isAddMovieOpen && !editingMovieId && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddMovieOpen(true)}
                className="w-full mb-3 gap-2 text-rose-400 hover:text-rose-300 border-border/80"
              >
                <Plus className="w-4 h-4 text-rose-400" />
                <span>{t("addMovie")}</span>
              </Button>
            )}

            {/* Add / Edit Movie Form */}
            {(isAddMovieOpen || editingMovieId) && (
              <form onSubmit={handleMovieSubmit} className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                    {editingMovieId ? t("editMovie") : t("addMovie")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("titleEn")}</label>
                    <Input
                      required={!titleRu}
                      placeholder={t("titleEnPlaceholder")}
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      className="min-h-11"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("titleRu")}</label>
                    <Input
                      required={!titleEn}
                      placeholder={t("titleRuPlaceholder")}
                      value={titleRu}
                      onChange={(e) => setTitleRu(e.target.value)}
                      className="min-h-11"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("mediaType")}</label>
                    <div className="relative w-full">
                      <select
                        value={mediaType}
                        onChange={(e) => setMediaType(e.target.value as MovieCategory)}
                        className="w-full min-h-11 pl-3 pr-8 bg-muted/40 border border-border/80 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 cursor-pointer transition-all"
                      >
                        <option value={MovieCategory.Movie}>{t("catMovies")}</option>
                        <option value={MovieCategory.Series}>{t("catSeries")}</option>
                        <option value={MovieCategory.Cartoon}>{t("catCartoons")}</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("categoryEn")}</label>
                    <Input
                      placeholder={t("movieCategoryEnPlaceholder")}
                      value={categoryEn}
                      onChange={(e) => setCategoryEn(e.target.value)}
                      className="min-h-11"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("categoryRu")}</label>
                    <Input
                      placeholder={t("movieCategoryRuPlaceholder")}
                      value={categoryRu}
                      onChange={(e) => setCategoryRu(e.target.value)}
                      className="min-h-11"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("releaseYear")}</label>
                    <Input
                      type="number"
                      placeholder={t("movieYearPlaceholder")}
                      value={year}
                      onChange={(e) => setYear(parseInt(e.target.value, 10))}
                      className="font-mono min-h-11"
                    />
                  </div>
                </div>

                <div className="flex gap-2 items-center mt-1">
                  <Input
                    required
                    placeholder={t("movieEmojisPlaceholder")}
                    value={emojisInput}
                    onChange={(e) => setEmojisInput(e.target.value)}
                    className="flex-1 font-mono text-sm min-h-11"
                  />
                  <Button
                    type="submit"
                    className="gap-1.5 bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={resetMovieForm}
                  >
                    {t("cancelEdit")}
                  </Button>
                </div>
              </form>
            )}

            {/* Movies List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
              {movies.map((m, idx) => (
                <div
                  key={m.id}
                  className={`flex items-center justify-between p-3 bg-card/40 border rounded-2xl transition-all backdrop-blur-sm ${editingMovieId === m.id
                    ? "border-rose-500/60 bg-rose-500/5"
                    : "border-border/60 hover:border-border"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-muted-foreground w-7">#{idx + 1}</span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-zinc-100">
                          {getBilingualText(m.title_en || m.title, m.title_ru, language)}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">({m.year})</span>
                        <Badge variant="secondary" className="text-[10px] uppercase font-bold py-0 h-4">
                          {getMediaTypeLabel(m.type)}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2 mt-1 text-base">
                        {m.emojis.map((emoji, i) => (
                          <span key={i} className="inline-block hover:scale-125 transition-transform">
                            {emoji}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditMovieClick(m)}
                      className="rounded-xl"
                      title={t("editMovie")}
                    >
                      <Edit3 className="w-4 h-4 text-muted-foreground hover:text-rose-400" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemoveMovie(m.id)}
                      className="rounded-xl hover:bg-destructive/10"
                      title={t("deleteMovie")}
                    >
                      <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* TAB 2: CUSTOM PLAYLISTS */}
          <TabsContent value={ManagerTabId.Lists} className="flex-1 flex flex-col overflow-hidden m-0">
            {/* Create Playlist Trigger Button */}
            {!isAddListOpen && !editingListId && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddListOpen(true)}
                className="w-full mb-3 gap-2 text-rose-400 hover:text-rose-300 border-border/80"
              >
                <Plus className="w-4 h-4 text-rose-400" />
                <span>{t("createList")}</span>
              </Button>
            )}

            {/* Playlist Form */}
            {(isAddListOpen || editingListId) && (
              <form onSubmit={handleListSubmit} className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <FolderHeart className="w-3.5 h-3.5 text-rose-400" />
                    {editingListId ? t("editList") : t("createList")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    required={!listNameRu}
                    placeholder={t("listNamePlaceholder")}
                    value={listNameEn}
                    onChange={(e) => setListNameEn(e.target.value)}
                    className="min-h-11"
                  />
                  <Input
                    required={!listNameEn}
                    placeholder={t("listNameRuPlaceholder")}
                    value={listNameRu}
                    onChange={(e) => setListNameRu(e.target.value)}
                    className="min-h-11"
                  />
                </div>

                {/* Checkbox selector for movies */}
                <div className="flex flex-col gap-1.5 mt-1">
                  <span className="text-[10px] text-muted-foreground font-sans font-semibold">
                    {t("selectMoviesForList")} ({selectedMovieIds.length} {t("selectedCountSuffix")}):
                  </span>
                  <div className="max-h-44 overflow-y-auto bg-zinc-950 border border-border/80 rounded-xl p-2 space-y-1.5 custom-scrollbar">
                    {movies.map((m) => {
                      const isChecked = selectedMovieIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          onClick={() => toggleMovieInList(m.id)}
                          className={`min-h-11 flex items-center justify-between px-3 py-1.5 rounded-xl border text-xs cursor-pointer transition-all ${isChecked
                            ? "bg-rose-500/10 border-rose-500/40 text-rose-200 font-semibold"
                            : "bg-muted/20 border-border/40 text-muted-foreground hover:text-foreground"
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => { }}
                              className="w-4 h-4 rounded border-border text-rose-500 focus:ring-rose-500"
                            />
                            <span className="text-xs font-semibold text-zinc-200">
                              {getBilingualText(m.title_en || m.title, m.title_ru, language)}
                            </span>
                          </div>
                          <span className="text-base">{m.emojis.slice(0, 3).join("")}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 mt-1">
                  <Button
                    type="submit"
                    className="gap-1.5 bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={resetListForm}
                  >
                    {t("cancelEdit")}
                  </Button>
                </div>
              </form>
            )}

            {/* Custom Playlists List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
              {customLists.map((list) => (
                <div
                  key={list.id}
                  className={`p-3.5 bg-card/40 border rounded-2xl flex items-center justify-between transition-all backdrop-blur-sm ${editingListId === list.id
                    ? "border-rose-500/60 bg-rose-500/5"
                    : "border-border/60 hover:border-border"
                    }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <FolderHeart className="w-4 h-4 text-rose-400" />
                      <span className="font-bold text-xs text-zinc-100">
                        {getBilingualText(list.name, list.name_ru, language)}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {list.movieIds.length} {t("moviesInPlaylist")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditListClick(list)}
                      className="rounded-xl"
                      title={t("editList")}
                    >
                      <Edit3 className="w-4 h-4 text-muted-foreground hover:text-rose-400" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteCustomList(list.id)}
                      className="rounded-xl hover:bg-destructive/10"
                      title={t("deleteList")}
                    >
                      <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        {/* Footer */}
        <div className="pt-3 mt-2 border-t border-border/60 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
          >
            {t("close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
