import React, { useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Film, Plus, Trash2, X, Sparkles, Download, Upload, Edit3, Check, FolderHeart, ChevronDown } from "lucide-react";
import { MovieItem, MovieCategory, MovieList } from "../../modes/types";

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
  t: (key: any) => string;
  language: "en" | "ru";
}

export function getBilingualText(
  enText: string | undefined,
  ruText: string | undefined,
  language: "en" | "ru" = "ru"
): string {
  if (language === "ru") {
    return ruText || enText || "";
  }
  return enText || ruText || "";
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
  language
}: MovieManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"movies" | "lists">("movies");
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [editingListId, setEditingListId] = useState<string | null>(null);

  // Form expansion visibility states (hidden by default)
  const [isAddMovieOpen, setIsAddMovieOpen] = useState(false);
  const [isAddListOpen, setIsAddListOpen] = useState(false);

  // Movie Form states
  const [titleEn, setTitleEn] = useState("");
  const [titleRu, setTitleRu] = useState("");
  const [categoryEn, setCategoryEn] = useState("");
  const [categoryRu, setCategoryRu] = useState("");
  const [mediaType, setMediaType] = useState<MovieCategory>("movie");
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [emojisInput, setEmojisInput] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descRu, setDescRu] = useState("");

  // Playlist Form states
  const [listNameEn, setListNameEn] = useState("");
  const [listNameRu, setListNameRu] = useState("");
  const [selectedMovieIds, setSelectedMovieIds] = useState<string[]>([]);

  if (!isOpen) return null;

  const resetMovieForm = () => {
    setEditingMovieId(null);
    setIsAddMovieOpen(false);
    setTitleEn("");
    setTitleRu("");
    setCategoryEn("");
    setCategoryRu("");
    setMediaType("movie");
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
    setMediaType(movie.type || "movie");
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
    const mainCategory = categoryEn.trim() || categoryRu.trim() || "General";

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
        description_ru: descRu.trim() || undefined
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
        description_ru: descRu.trim() || undefined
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
        movieIds: selectedMovieIds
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
          alert(t("importSuccess"));
        } else {
          alert(t("importFailed"));
        }
      }
    };
    reader.readAsText(file);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-zinc-950 border border-zinc-800/90 rounded-3xl p-6 shadow-2xl shadow-rose-950/40 text-zinc-100 flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 mb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100">{t("manageMovies")}</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("movies");
                    resetMovieForm();
                    resetListForm();
                  }}
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeTab === "movies"
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {t("moviesTab")} ({movies.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("lists");
                    resetMovieForm();
                    resetListForm();
                  }}
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeTab === "lists"
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {t("listsTab")} ({customLists.length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onExportJson}
              className="h-8 flex items-center gap-1.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              <span>{t("exportMovies")}</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-8 flex items-center gap-1.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-rose-400" />
              <span>{t("importMovies")}</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".json"
              className="hidden"
            />

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-200 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* TAB 1: MOVIES LIBRARY */}
        {activeTab === "movies" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Add Movie Trigger Button (Visible when form is closed) */}
            {!isAddMovieOpen && !editingMovieId && (
              <button
                type="button"
                onClick={() => setIsAddMovieOpen(true)}
                className="w-full mb-3 h-9 px-4 bg-zinc-900/60 hover:bg-zinc-800/80 border border-zinc-800/80 hover:border-rose-500/40 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-rose-400 hover:text-rose-300 hover:scale-[1.005] active:scale-[0.995] transition-all cursor-pointer shadow-md"
              >
                <Plus className="w-4 h-4 text-rose-400" />
                <span>{t("addMovie")}</span>
              </button>
            )}

            {/* Add / Edit Movie Form (Shown on demand or during edit) */}
            {(isAddMovieOpen || editingMovieId) && (
              <form onSubmit={handleMovieSubmit} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                    {editingMovieId ? t("editMovie") : t("addMovie")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("titleEn")}</label>
                    <input
                      type="text"
                      required={!titleRu}
                      placeholder={t("titleEnPlaceholder")}
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("titleRu")}</label>
                    <input
                      type="text"
                      required={!titleEn}
                      placeholder={t("titleRuPlaceholder")}
                      value={titleRu}
                      onChange={(e) => setTitleRu(e.target.value)}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("mediaType")}</label>
                    <div className="relative w-full">
                      <select
                        value={mediaType}
                        onChange={(e) => setMediaType(e.target.value as MovieCategory)}
                        className="w-full h-9 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 cursor-pointer transition-all"
                      >
                        <option value="movie">{t("catMovies")}</option>
                        <option value="series">{t("catSeries")}</option>
                        <option value="cartoon">{t("catCartoons")}</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("categoryEn")}</label>
                    <input
                      type="text"
                      placeholder="e.g. Sci-Fi / Action"
                      value={categoryEn}
                      onChange={(e) => setCategoryEn(e.target.value)}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("categoryRu")}</label>
                    <input
                      type="text"
                      placeholder="напр. Фантастика"
                      value={categoryRu}
                      onChange={(e) => setCategoryRu(e.target.value)}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">{t("releaseYear")}</label>
                    <input
                      type="number"
                      placeholder="e.g. 2010"
                      value={year}
                      onChange={(e) => setYear(parseInt(e.target.value, 10))}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-mono focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                    />
                  </div>
                </div>

                <div className="flex gap-2 items-center mt-1">
                  <input
                    type="text"
                    required
                    placeholder={t("movieEmojisPlaceholder")}
                    value={emojisInput}
                    onChange={(e) => setEmojisInput(e.target.value)}
                    className="flex-1 h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 font-mono transition-all"
                  />
                  <button
                    type="submit"
                    className="h-9 px-5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-rose-950/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </button>
                  <button
                    type="button"
                    onClick={resetMovieForm}
                    className="h-9 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    {t("cancelEdit")}
                  </button>
                </div>
              </form>
            )}

            {/* Movies List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
              {movies.map((m, idx) => (
                <div
                  key={m.id}
                  className={`flex items-center justify-between p-3 bg-zinc-900/30 border rounded-2xl transition-all ${
                    editingMovieId === m.id
                      ? "border-rose-500/60 bg-rose-500/5"
                      : "border-zinc-800/80 hover:border-zinc-700/80"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-zinc-500 w-7">#{idx + 1}</span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-zinc-100">
                          {getBilingualText(m.title_en || m.title, m.title_ru, language)}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono">({m.year})</span>
                        <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-[10px] text-zinc-300 uppercase font-bold">
                          {m.type || 'movie'}
                        </span>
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
                    <button
                      onClick={() => handleEditMovieClick(m)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-rose-400 border border-zinc-800 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      title={t("editMovie")}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onRemoveMovie(m.id)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950/40 text-zinc-500 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      title={t("deleteMovie")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOM PLAYLISTS */}
        {activeTab === "lists" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Create Playlist Trigger Button (Visible when form is closed) */}
            {!isAddListOpen && !editingListId && (
              <button
                type="button"
                onClick={() => setIsAddListOpen(true)}
                className="w-full mb-3 h-9 px-4 bg-zinc-900/60 hover:bg-zinc-800/80 border border-zinc-800/80 hover:border-rose-500/40 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-rose-400 hover:text-rose-300 hover:scale-[1.005] active:scale-[0.995] transition-all cursor-pointer shadow-md"
              >
                <Plus className="w-4 h-4 text-rose-400" />
                <span>{t("createList")}</span>
              </button>
            )}

            {/* Playlist Form (Shown on demand or during edit) */}
            {(isAddListOpen || editingListId) && (
              <form onSubmit={handleListSubmit} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <FolderHeart className="w-3.5 h-3.5 text-rose-400" />
                    {editingListId ? t("editList") : t("createList")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required={!listNameRu}
                    placeholder={t("listNamePlaceholder")}
                    value={listNameEn}
                    onChange={(e) => setListNameEn(e.target.value)}
                    className="h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                  />
                  <input
                    type="text"
                    required={!listNameEn}
                    placeholder={t("listNameRuPlaceholder")}
                    value={listNameRu}
                    onChange={(e) => setListNameRu(e.target.value)}
                    className="h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 transition-all"
                  />
                </div>

                {/* Checkbox selector for movies */}
                <div className="flex flex-col gap-1.5 mt-1">
                  <span className="text-[10px] text-zinc-400 font-sans font-semibold">
                    {t("selectMoviesForList")} ({selectedMovieIds.length} selected):
                  </span>
                  <div className="max-h-36 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl p-2 space-y-1.5 custom-scrollbar">
                    {movies.map((m) => {
                      const isChecked = selectedMovieIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          onClick={() => toggleMovieInList(m.id)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? "bg-rose-500/10 border-rose-500/40 text-rose-200 font-semibold"
                              : "bg-zinc-900/40 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="rounded border-zinc-700 text-rose-500 focus:ring-rose-500"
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
                  <button
                    type="submit"
                    className="h-9 px-5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-rose-950/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </button>
                  <button
                    type="button"
                    onClick={resetListForm}
                    className="h-9 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    {t("cancelEdit")}
                  </button>
                </div>
              </form>
            )}

            {/* Custom Playlists List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
              {customLists.map((list) => (
                <div
                  key={list.id}
                  className={`p-3.5 bg-zinc-900/30 border rounded-2xl flex items-center justify-between transition-all ${
                    editingListId === list.id
                      ? "border-rose-500/60 bg-rose-500/5"
                      : "border-zinc-800/80 hover:border-zinc-700/80"
                  }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <FolderHeart className="w-4 h-4 text-rose-400" />
                      <span className="font-bold text-xs text-zinc-100">
                        {getBilingualText(list.name, list.name_ru, language)}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {list.movieIds.length} {t("moviesInPlaylist")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleEditListClick(list)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-rose-400 border border-zinc-800 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      title={t("editList")}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeleteCustomList(list.id)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950/40 text-zinc-500 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      title={t("deleteList")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="pt-4 mt-3 border-t border-zinc-800/80 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 hover:text-white transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            {t("close")}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
