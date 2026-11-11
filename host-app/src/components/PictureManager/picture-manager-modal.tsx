import React, { useState, useRef } from "react";
import {
  Image as ImageIcon,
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
import { PictureSet, PictureItem, MovieCategory } from "../../modes/types";
import { optimizeImageFile, optimizeImageFiles } from "../../lib/imageOptimizer";
import { Language, TranslateFn } from "../../hooks/useI18n";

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
  t: TranslateFn;
  language: Language;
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
  t,
}: PictureManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addImageFileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<string>("pictures");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>(MovieCategory.All);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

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

  const showFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback(null), 3500);
  };

  const totalPicturesCount = sets.reduce((acc, s) => acc + s.items.length, 0);

  const allPicturesWithSet = sets.flatMap((s) =>
    s.items.map((item) => ({ ...item, setName: s.name, parentSetId: s.id }))
  );

  const displayedPictures =
    selectedCategoryFilter === MovieCategory.All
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
        setId: destSetId,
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
          showFeedback(t("importPicturesSuccess"), false);
        } else {
          showFeedback(t("importPicturesFailed"), true);
        }
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] bg-zinc-950 border-border/80 p-6 flex flex-col overflow-hidden sm:rounded-3xl shadow-2xl">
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
        <DialogHeader className="pb-3 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base font-bold text-zinc-100 flex items-center gap-2">
                  {t("manageSets")}
                  <Badge variant="outline" className="text-[10px] border-cyan-500/30 text-cyan-400">
                    {totalPicturesCount} {t("itemsCountSuffix")}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {t("pictureSetsDescription")}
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
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t("exportPictures")}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs text-zinc-300 hover:text-white"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t("importPictures")}</span>
              </Button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImportFileUpload}
                accept=".json"
                className="hidden"
              />
            </div>
          </div>
        </DialogHeader>

        {/* Tabs Interface */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val);
            resetPictureForm();
            resetCategoryForm();
          }}
          className="flex-1 flex flex-col overflow-hidden pt-2"
        >
          <TabsList className="self-start mb-3 h-auto p-1">
            <TabsTrigger value="pictures" className="min-h-11 gap-1.5 text-xs">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{t("picturesTab")}</span>
              <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {totalPicturesCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="categories" className="min-h-11 gap-1.5 text-xs">
              <FolderHeart className="w-3.5 h-3.5" />
              <span>{t("categoriesTab")}</span>
              <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {sets.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: PICTURES CATALOGUE */}
          <TabsContent value="pictures" className="flex-1 flex flex-col overflow-hidden m-0">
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
                    className="w-full min-h-11 pl-3 pr-8 bg-muted/40 border border-border/80 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all cursor-pointer"
                  >
                    <option value={MovieCategory.All}>{t("allCategories")}</option>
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
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setIsAddPictureOpen(true);
                    if (selectedCategoryFilter !== MovieCategory.All) {
                      setTargetSetId(selectedCategoryFilter);
                    }
                  }}
                  className="gap-1.5 text-cyan-400 hover:text-cyan-300 border-border/80"
                >
                  <Plus className="w-4 h-4 text-cyan-400" />
                  <span>{t("addPicture")}</span>
                </Button>
              )}
            </div>

            {/* Add / Edit Picture Form */}
            {(isAddPictureOpen || editingPicture) && (
              <form
                onSubmit={handlePictureSubmit}
                className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3.5 animate-in zoom-in-95 duration-150 backdrop-blur-sm"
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
                    <Input
                      placeholder={t("pictureTitlePlaceholder")}
                      value={pictureTitle}
                      onChange={(e) => setPictureTitle(e.target.value)}
                      className="min-h-11"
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
                        className="w-full min-h-11 pl-3 pr-8 bg-muted/40 border border-border/80 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 transition-all cursor-pointer"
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
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isOptimizing}
                      onClick={() => addImageFileInputRef.current?.click()}
                      className="w-full gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{t("uploadPictures")}</span>
                    </Button>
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
                  <div className="flex items-center gap-3 p-2 bg-muted/30 border border-border/60 rounded-xl">
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-border bg-zinc-950 shrink-0">
                      <img
                        src={uploadedPreviewUrl}
                        alt={pictureTitle || t("pictureLabel")}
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
                  <Button
                    type="submit"
                    disabled={!uploadedPreviewUrl}
                    className="gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={resetPictureForm}
                    className="gap-1.5"
                  >
                    {t("cancelEdit")}
                  </Button>
                </div>
              </form>
            )}

            {/* Pictures Grid Display */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {displayedPictures.map((pic) => (
                  <div
                    key={pic.id}
                    className="group relative bg-card/40 border border-border/60 hover:border-cyan-500/50 rounded-2xl p-2 flex flex-col gap-2 transition-all backdrop-blur-sm"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950 border border-border/60">
                      <img
                        src={pic.imageUrl}
                        alt={pic.title || t("pictureLabel")}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          onClick={() => handleEditPictureClick(pic.parentSetId, pic)}
                          className="rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-zinc-700/80 shadow-md"
                          title={t("editPicture")}
                        >
                          <Edit3 className="w-4 h-4 text-cyan-400" />
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          onClick={() => onRemovePicture(pic.parentSetId, pic.id)}
                          className="rounded-xl bg-zinc-950/85 hover:bg-red-950 border border-red-500/40 shadow-md"
                          title={t("deletePicture")}
                        >
                          <Trash2 className="w-4 h-4 text-red-400" />
                        </Button>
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
                <div className="py-12 flex flex-col items-center justify-center text-center text-muted-foreground text-xs font-mono gap-2">
                  <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
                  <span>{t("emptySetUploadPrompt")}</span>
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: CATEGORIES & SETS */}
          <TabsContent value="categories" className="flex-1 flex flex-col overflow-hidden m-0">
            {/* Create Category Trigger Button */}
            {!isAddCategoryOpen && !editingCategoryId && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddCategoryOpen(true)}
                className="w-full mb-3 gap-2 text-cyan-400 hover:text-cyan-300 border-border/80"
              >
                <Plus className="w-4 h-4 text-cyan-400" />
                <span>{t("addCategory")}</span>
              </Button>
            )}

            {/* Category Form */}
            {(isAddCategoryOpen || editingCategoryId) && (
              <form
                onSubmit={handleCategorySubmit}
                className="bg-card/70 border border-border/80 rounded-2xl p-4 mb-4 flex flex-col gap-3 animate-in zoom-in-95 duration-150 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                    <FolderHeart className="w-3.5 h-3.5 text-cyan-400" />
                    {editingCategoryId ? t("editCategory") : t("addCategory")}
                  </span>
                </div>

                <div className="flex gap-2 items-center">
                  <Input
                    required
                    placeholder={t("categoryNamePlaceholder")}
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    className="flex-1 min-h-11"
                  />
                  <Button
                    type="submit"
                    className="gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white"
                  >
                    <Check className="w-4 h-4" />
                    {t("saveChanges")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={resetCategoryForm}
                  >
                    {t("cancelEdit")}
                  </Button>
                </div>
              </form>
            )}

            {/* Categories List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
              {sets.map((set) => (
                <div
                  key={set.id}
                  className={`p-3.5 bg-card/40 border rounded-2xl flex items-center justify-between transition-all backdrop-blur-sm ${editingCategoryId === set.id
                      ? "border-cyan-500/60 bg-cyan-500/5"
                      : "border-border/60 hover:border-border"
                    }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <FolderHeart className="w-4 h-4 text-cyan-400" />
                      <span className="font-bold text-xs text-zinc-100">{set.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {set.items.length} {t("picsCount")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditCategoryClick(set)}
                      className="rounded-xl"
                      title={t("editCategory")}
                    >
                      <Edit3 className="w-4 h-4 text-muted-foreground hover:text-cyan-400" />
                    </Button>
                    {sets.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onDeleteSet(set.id)}
                        className="rounded-xl hover:bg-destructive/10"
                        title={t("deleteCategory")}
                      >
                        <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    )}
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
