import { Download, FolderHeart, Image as ImageIcon, Plus, Sparkles, Upload } from "lucide-react";
import { Badge, Button, Input, ModalShell, Select, TabsContent } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { MovieCategory, PictureSet } from "@/modes/types";
import { PictureForm } from "./PictureForm";
import { PictureGrid } from "./PictureGrid";
import { SetsTab } from "./SetsTab";
import { usePictureManagerForm } from "./usePictureManagerForm";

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
}: PictureManagerModalProps) {
  const t = useT();
  const {
    state,
    dispatch,
    feedback,
    fileInputRef,
    addImageFileInputRef,
    defaultSetId,
    handleSingleImageUpload,
    handleBulkImageUpload,
    handlePictureSubmit,
    handleCategorySubmit,
    handleImportFileUpload,
  } = usePictureManagerForm({
    sets,
    onAddSet,
    onUpdateSet,
    onAddPicture,
    onAddPictures,
    onUpdatePicture,
    onImportJson,
  });

  const totalPicturesCount = sets.reduce((acc, s) => acc + s.items.length, 0);
  const allPicturesWithSet = sets.flatMap((s) =>
    s.items.map((item) => ({ ...item, setName: s.name, parentSetId: s.id }))
  );
  const displayedPictures =
    state.selectedCategoryFilter === MovieCategory.All
      ? allPicturesWithSet
      : allPicturesWithSet.filter((p) => p.parentSetId === state.selectedCategoryFilter);

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      closeLabel={t("close")}
      icon={<ImageIcon className="w-5 h-5" />}
      tone="cyan"
      size="fullscreen"
      title={t("manageSets")}
      titleBadge={
        <Badge variant="outline" className="text-[10px] border-cyan-500/30 text-cyan-700 dark:text-cyan-400">
          {totalPicturesCount} {t("itemsCountSuffix")}
        </Badge>
      }
      description={t("pictureSetsDescription")}
      feedback={{ message: feedback?.text, tone: feedback?.isError ? "error" : "success" }}
      overlay={
        state.isOptimizing ? (
          <div className="absolute inset-0 z-50 bg-background/85 dark:bg-black/80 backdrop-blur-md rounded-none flex flex-col items-center justify-center gap-3 p-6 animate-in fade-in duration-200">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 dark:bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-700 dark:text-cyan-400">
              <Sparkles className="w-6 h-6 animate-spin" />
            </div>
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-sm font-bold text-foreground font-sans">
                {t("optimizingImages")}
              </span>
              {state.optimizingProgress && state.optimizingProgress.total > 0 && (
                <span className="text-xs font-mono text-cyan-700 dark:text-cyan-400">
                  {state.optimizingProgress.processed} / {state.optimizingProgress.total}
                </span>
              )}
            </div>
          </div>
        ) : undefined
      }
      headerActions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={onExportJson}
            className="gap-1.5 text-xs text-foreground"
          >
            <Download className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            <span>{t("exportPictures")}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="gap-1.5 text-xs text-foreground"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            <span>{t("importPictures")}</span>
          </Button>
          <Input
            type="file"
            ref={fileInputRef}
            onChange={handleImportFileUpload}
            accept=".json"
            className="hidden"
          />
        </>
      }
      tabs={{
        value: state.activeTab,
        onValueChange: (val) => dispatch({ type: "SET_TAB", tab: val, defaultSetId }),
        gridColsClassName: "grid-cols-2 self-start mb-3",
        items: [
          {
            value: "pictures",
            label: (
              <>
                <span>{t("picturesTab")}</span>
                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                  {totalPicturesCount}
                </Badge>
              </>
            ),
            icon: <ImageIcon className="w-3.5 h-3.5" />,
          },
          {
            value: "categories",
            label: (
              <>
                <span>{t("categoriesTab")}</span>
                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                  {sets.length}
                </Badge>
              </>
            ),
            icon: <FolderHeart className="w-3.5 h-3.5" />,
          },
        ],
      }}
    >
      <TabsContent value="pictures" className="flex-1 min-h-0 flex flex-col overflow-hidden m-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3 shrink-0">
          <div className="flex items-center gap-2.5 flex-1 min-w-[220px] max-w-sm">
            <span className="text-xs font-semibold text-muted-foreground font-sans whitespace-nowrap">
              {t("selectCategoryForPicture")}:
            </span>
            <Select
              wrapperClassName="flex-1"
              value={state.selectedCategoryFilter}
              onChange={(e) => dispatch({ type: "SET_CATEGORY_FILTER", filter: e.target.value })}
              aria-label={t("selectCategoryForPicture")}
              className="bg-muted/40 border-border/80 focus:border-cyan-500/60 focus:ring-cyan-500/40"
            >
              <option value={MovieCategory.All}>{t("allCategories")}</option>
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.items.length})
                </option>
              ))}
            </Select>
          </div>

          {!state.isAddPictureOpen && !state.editingPicture && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                dispatch({
                  type: "OPEN_ADD_PICTURE",
                  targetSetId:
                    state.selectedCategoryFilter !== MovieCategory.All
                      ? state.selectedCategoryFilter
                      : undefined,
                })
              }
              className="gap-1.5 text-cyan-700 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 border-border/80"
            >
              <Plus className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
              <span>{t("addPicture")}</span>
            </Button>
          )}
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden">
          {(state.isAddPictureOpen || state.editingPicture) && (
            <div className="lg:w-[420px] xl:w-[460px] shrink-0 lg:overflow-y-auto pr-1 custom-scrollbar">
              <PictureForm
                sets={sets}
                state={state}
                dispatch={dispatch}
                defaultSetId={defaultSetId}
                addImageFileInputRef={addImageFileInputRef}
                onSingleImageUpload={handleSingleImageUpload}
                onBulkImageUpload={handleBulkImageUpload}
                onSubmit={handlePictureSubmit}
              />
            </div>
          )}

          <PictureGrid
            pictures={displayedPictures}
            onEdit={(setId, picture) => dispatch({ type: "EDIT_PICTURE", setId, picture })}
            onRemove={onRemovePicture}
          />
        </div>
      </TabsContent>

      <SetsTab
        sets={sets}
        state={state}
        dispatch={dispatch}
        onSubmit={handleCategorySubmit}
        onDeleteSet={onDeleteSet}
      />

      <div className="pt-3 mt-2 border-t border-border/60 flex justify-end shrink-0">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </ModalShell>
  );
}
