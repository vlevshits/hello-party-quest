import React, { useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  X,
  Sparkles,
  Download,
  Upload,
  Edit3,
  Check,
  FolderHeart,
  ChevronDown
} from "lucide-react";
import { PictureSet, PictureItem } from "../../modes/types";
import { optimizeImageFile, optimizeImageFiles } from "../../lib/imageOptimizer";

export interface PictureManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sets: PictureSet[];
  onAddSet: (name: string) => PictureSet;
  onUpdateSet: (setId: string, name: string) => void;
  onDeleteSet: (setId: string) => void;
  onAddPicture: (setId: string, imageUrl: string, title?: string) => void;
  onAddPictures?: (setId: string, items: Array<{ imageUrl: string; title?: string }>) => void;
  onUpdatePicture: (
    setId: string,
    pictureId: string,
    updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }
  ) => void;
  onRemovePicture: (setId: string, pictureId: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonString: string) => boolean;
  t: (key: any) => string;
  language: "en" | "ru";
}

export function PictureManagerModal({
  isOpen,
  onClose,
  sets = [],
  onAddSet,
  onUpdateSet,
  onDeleteSet,
  onAddPicture,
  onAddPictures,
  onUpdatePicture,
  onRemovePicture,
  onExportJson,
  onImportJson,
  t
}: PictureManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addImageFileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"pictures" | "categories">("pictures");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");

  // Picture editing & adding state
  const [editingPicture, setEditingPicture] = useState<{ setId: string; picture: PictureItem } | null>(null);
  const [isAddPictureOpen, setIsAddPictureOpen] = useState(false);
  const [pictureTitle, setPictureTitle] = useState("");
  const [targetSetId, setTargetSetId] = useState<string>(sets[0]?.id || "");
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>("");
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizingProgress, setOptimizingProgress] = useState<{ processed: number; total: number } | null>(null);

  // Category editing & adding state
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [categoryName, setCategoryName] = useState("");

  if (!isOpen) return null;

  const totalPicturesCount = sets.reduce((acc, s) => acc + s.items.length, 0);

  const allPicturesWithSet = sets.flatMap((s) =>
    s.items.map((item) => ({ ...item, setName: s.name, parentSetId: s.id }))
  );

  const displayedPictures =
    selectedCategoryFilter === "all"
      ? allPicturesWithSet
      : allPicturesWithSet.filter((p) => p.parentSetId === selectedCategoryFilter);

  const resetPictureForm = () => {
    setEditingPicture(null);
    setIsAddPictureOpen(false);
    setPictureTitle("");
    setTargetSetId(sets[0]?.id || "");
    setUploadedPreviewUrl("");
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setIsAddCategoryOpen(false);
    setCategoryName("");
  };

  const handleEditPictureClick = (parentSetId: string, item: PictureItem) => {
    setEditingPicture({ setId: parentSetId, picture: item });
    setPictureTitle(item.title || "");
    setTargetSetId(parentSetId);
    setUploadedPreviewUrl(item.imageUrl);
    setIsAddPictureOpen(true);
  };

  const handleEditCategoryClick = (category: PictureSet) => {
    setEditingCategoryId(category.id);
    setCategoryName(category.name);
    setIsAddCategoryOpen(true);
  };

  const handleSingleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    if (!pictureTitle.trim()) {
      const cleanTitle = file.name.replace(/\.[^/.]+$/, "").trim();
      setPictureTitle(cleanTitle);
    }

    try {
      setIsOptimizing(true);
      const optimizedDataUrl = await optimizeImageFile(file);
      setUploadedPreviewUrl(optimizedDataUrl);
    } catch (err) {
      console.error("Failed to optimize single image:", err);
    } finally {
      setIsOptimizing(false);
      if (addImageFileInputRef.current) addImageFileInputRef.current.value = "";
    }
  };

  const handleBulkImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const destSetId = targetSetId || sets[0]?.id;
    if (!files || files.length === 0 || !destSetId) return;

    try {
      setIsOptimizing(true);
      setOptimizingProgress({ processed: 0, total: files.length });

      const optimizedResults = await optimizeImageFiles(files, (processed, total) => {
        setOptimizingProgress({ processed, total });
      });

      if (onAddPictures) {
        onAddPictures(destSetId, optimizedResults);
      } else {
        optimizedResults.forEach((item) => {
          onAddPicture(destSetId, item.imageUrl, item.title);
        });
      }
    } catch (err) {
      console.error("Failed to optimize batch images:", err);
    } finally {
      setIsOptimizing(false);
      setOptimizingProgress(null);
      if (addImageFileInputRef.current) addImageFileInputRef.current.value = "";
      resetPictureForm();
    }
  };

  const handlePictureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const destSetId = targetSetId || sets[0]?.id;
    if (!destSetId || !uploadedPreviewUrl) return;

    if (editingPicture) {
      onUpdatePicture(editingPicture.setId, editingPicture.picture.id, {
        title: pictureTitle.trim() || undefined,
        setId: destSetId
      });
    } else {
      onAddPicture(destSetId, uploadedPreviewUrl, pictureTitle.trim() || undefined);
    }

    resetPictureForm();
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    if (editingCategoryId) {
      onUpdateSet(editingCategoryId, categoryName.trim());
    } else {
      onAddSet(categoryName.trim());
    }

    resetCategoryForm();
  };

  const handleImportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportJson(content);
        if (success) {
          alert(t("importPicturesSuccess"));
        } else {
          alert(t("importPicturesFailed"));
        }
      }
    };
    reader.readAsText(file);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-zinc-950 border border-zinc-800/90 rounded-3xl p-6 shadow-2xl shadow-cyan-950/40 text-zinc-100 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Loading Overlay during Image Optimization */}
        {isOptimizing && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-md rounded-3xl flex flex-col items-center justify-center gap-3 p-6 animate-in fade-in duration-200">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Sparkles className="w-6 h-6 animate-spin" />
            </div>
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-sm font-bold text-zinc-100 font-sans">
                {t("optimizingImages")}
              </span>
              {optimizingProgress && optimizingProgress.total > 0 && (
                <span className="text-xs font-mono text-cyan-400">
                  {optimizingProgress.processed} / {optimizingProgress.total}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 mb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100">{t("manageSets")}</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("pictures");
                    resetPictureForm();
                    resetCategoryForm();
                  }}
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeTab === "pictures"
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {t("picturesTab")} ({totalPicturesCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("categories");
                    resetPictureForm();
                    resetCategoryForm();
                  }}
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeTab === "categories"
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {t("categoriesTab")} ({sets.length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onExportJson}
              className="h-8 flex items-center gap-1.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t("exportPictures")}</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-8 flex items-center gap-1.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t("importPictures")}</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportFileUpload}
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

        {/* TAB 1: PICTURES CATALOGUE */}
        {activeTab === "pictures" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Top Toolbar: Filter & Add Action */}
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5 flex-1 max-w-sm">
                <span className="text-xs font-semibold text-zinc-400 font-sans whitespace-nowrap">
                  {t("selectCategoryForPicture")}:
                </span>
                <div className="relative flex-1">
                  <select
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    className="w-full h-9 pl-3 pr-8 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all cursor-pointer"
                  >
                    <option value="all">{t("allCategories")}</option>
                    {sets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.items.length})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {!isAddPictureOpen && !editingPicture && (
                <button
                  type="button"
                  onClick={() => {
                    setIsAddPictureOpen(true);
                    if (selectedCategoryFilter !== "all") {
                      setTargetSetId(selectedCategoryFilter);
                    }
                  }}
                  className="h-9 px-3.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-cyan-500/40 rounded-xl flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-md"
                >
                  <Plus className="w-4 h-4 text-cyan-400" />
                  <span>{t("addPicture")}</span>
                </button>
              )}
            </div>

            {/* Add / Edit Picture Form */}
            {(isAddPictureOpen || editingPicture) && (
              <form
                onSubmit={handlePictureSubmit}
                className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    {editingPicture ? t("editPicture") : t("addPicture")}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">
                      {t("pictureTitleLabel")}
                    </label>
                    <input
                      type="text"
                      placeholder={t("pictureTitlePlaceholder")}
                      value={pictureTitle}
                      onChange={(e) => setPictureTitle(e.target.value)}
                      className="w-full h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all"
                    />
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">
                      {t("selectCategoryForPicture")}
                    </label>
                    <div className="relative w-full">
                      <select
                        value={targetSetId}
                        onChange={(e) => setTargetSetId(e.target.value)}
                        className="w-full h-9 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all cursor-pointer"
                      >
                        {sets.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans block mb-1.5">
                      {t("imageFileLabel")}
                    </label>
                    <button
                      type="button"
                      disabled={isOptimizing}
                      onClick={() => addImageFileInputRef.current?.click()}
                      className="w-full h-9 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 hover:border-cyan-500/40 text-xs font-semibold text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{t("uploadPictures")}</span>
                    </button>
                    <input
                      type="file"
                      ref={addImageFileInputRef}
                      onChange={editingPicture ? handleSingleImageUpload : handleBulkImageUpload}
                      multiple={!editingPicture}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                </div>

                {/* Preview Thumbnail if selected */}
                {uploadedPreviewUrl && (
                  <div className="flex items-center gap-3 p-2 bg-zinc-950/60 border border-zinc-800 rounded-xl">
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-zinc-700 bg-zinc-900 shrink-0">
                      <img
                        src={uploadedPreviewUrl}
                        alt="preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col gap-0.5 overflow-hidden">
                      <span className="text-xs font-bold text-zinc-200 truncate">
                        {pictureTitle || t("pictureLabel")}
                      </span>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        {sets.find((s) => s.id === targetSetId)?.name}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 mt-1">
                  <button
                    type="submit"
                    disabled={!uploadedPreviewUrl}
                    className="h-9 px-5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-cyan-950/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </button>
                  <button
                    type="button"
                    onClick={resetPictureForm}
                    className="h-9 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    {t("cancelEdit")}
                  </button>
                </div>
              </form>
            )}

            {/* Pictures Grid Display */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {displayedPictures.map((pic) => (
                  <div
                    key={pic.id}
                    className="group relative bg-zinc-900/30 border border-zinc-800/80 hover:border-cyan-500/50 rounded-2xl p-2 flex flex-col gap-2 transition-all"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
                      <img
                        src={pic.imageUrl}
                        alt={pic.title || "image"}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-opacity">
                        <button
                          type="button"
                          onClick={() => handleEditPictureClick(pic.parentSetId, pic)}
                          className="p-1.5 rounded-lg bg-zinc-900/90 text-zinc-200 hover:text-cyan-400 hover:scale-110 transition-transform cursor-pointer"
                          title={t("editPicture")}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemovePicture(pic.parentSetId, pic.id)}
                          className="p-1.5 rounded-lg bg-zinc-900/90 text-zinc-400 hover:text-red-400 hover:scale-110 transition-transform cursor-pointer"
                          title={t("deletePicture")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col px-0.5">
                      <span className="text-xs font-bold text-zinc-200 truncate">
                        {pic.title || t("pictureLabel")}
                      </span>
                      <span className="text-[10px] text-cyan-400/80 font-mono truncate">
                        {pic.setName}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {displayedPictures.length === 0 && (
                <div className="py-12 flex flex-col items-center justify-center text-center text-zinc-500 text-xs font-mono gap-2">
                  <ImageIcon className="w-8 h-8 text-zinc-700" />
                  <span>{t("emptySetUploadPrompt")}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CATEGORIES & SETS */}
        {activeTab === "categories" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Create Category Trigger Button */}
            {!isAddCategoryOpen && !editingCategoryId && (
              <button
                type="button"
                onClick={() => setIsAddCategoryOpen(true)}
                className="w-full mb-3 h-9 px-4 bg-zinc-900/60 hover:bg-zinc-800/80 border border-zinc-800/80 hover:border-cyan-500/40 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-cyan-400 hover:text-cyan-300 hover:scale-[1.005] active:scale-[0.995] transition-all cursor-pointer shadow-md"
              >
                <Plus className="w-4 h-4 text-cyan-400" />
                <span>{t("addCategory")}</span>
              </button>
            )}

            {/* Category Form */}
            {(isAddCategoryOpen || editingCategoryId) && (
              <form
                onSubmit={handleCategorySubmit}
                className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-4 mb-4 flex flex-col gap-3 animate-in zoom-in-95 duration-150"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <FolderHeart className="w-3.5 h-3.5 text-cyan-400" />
                    {editingCategoryId ? t("editCategory") : t("addCategory")}
                  </span>
                </div>

                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    required
                    placeholder={t("categoryNamePlaceholder")}
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    className="flex-1 h-9 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-500 font-sans focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all"
                  />
                  <button
                    type="submit"
                    className="h-9 px-5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-cyan-950/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </button>
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="h-9 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    {t("cancelEdit")}
                  </button>
                </div>
              </form>
            )}

            {/* Categories List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
              {sets.map((set) => (
                <div
                  key={set.id}
                  className={`p-3.5 bg-zinc-900/30 border rounded-2xl flex items-center justify-between transition-all ${
                    editingCategoryId === set.id
                      ? "border-cyan-500/60 bg-cyan-500/5"
                      : "border-zinc-800/80 hover:border-zinc-700/80"
                  }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <FolderHeart className="w-4 h-4 text-cyan-400" />
                      <span className="font-bold text-xs text-zinc-100">{set.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {set.items.length} {t("picsCount")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleEditCategoryClick(set)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-cyan-400 border border-zinc-800 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                      title={t("editCategory")}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {sets.length > 1 && (
                      <button
                        onClick={() => onDeleteSet(set.id)}
                        className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950/40 text-zinc-500 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                        title={t("deleteCategory")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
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
