import { ChangeEvent, FormEvent, useReducer, useRef } from "react";
import { useAsyncAction } from "@/hooks/infra/useAsyncAction";
import { useTransientMessage } from "@/hooks/infra/useTransientMessage";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { optimizeImageFile, optimizeImageFiles } from "@/lib/imageOptimizer";
import { MovieCategory, PictureItem, PictureSet } from "@/modes/types";

export interface PictureManagerFormState {
  activeTab: string;
  selectedCategoryFilter: string;
  editingPicture: { setId: string; picture: PictureItem } | null;
  isAddPictureOpen: boolean;
  pictureTitle: string;
  targetSetId: string;
  uploadedPreviewUrl: string;
  isOptimizing: boolean;
  optimizingProgress: { processed: number; total: number } | null;
  editingCategoryId: string | null;
  isAddCategoryOpen: boolean;
  categoryName: string;
}

export type PictureManagerFormAction =
  | { type: "SET_TAB"; tab: string; defaultSetId: string }
  | { type: "SET_CATEGORY_FILTER"; filter: string }
  | { type: "OPEN_ADD_PICTURE"; targetSetId?: string }
  | { type: "RESET_PICTURE_FORM"; defaultSetId: string }
  | { type: "EDIT_PICTURE"; setId: string; picture: PictureItem }
  | { type: "SET_PICTURE_TITLE"; title: string }
  | { type: "SET_TARGET_SET_ID"; setId: string }
  | { type: "SET_PREVIEW_URL"; url: string }
  | { type: "SET_OPTIMIZING"; isOptimizing: boolean; progress?: { processed: number; total: number } | null }
  | { type: "OPEN_ADD_CATEGORY" }
  | { type: "RESET_CATEGORY_FORM" }
  | { type: "EDIT_CATEGORY"; category: PictureSet }
  | { type: "SET_CATEGORY_NAME"; name: string };

function createInitialState(defaultSetId: string): PictureManagerFormState {
  return {
    activeTab: "pictures",
    selectedCategoryFilter: MovieCategory.All,
    editingPicture: null,
    isAddPictureOpen: false,
    pictureTitle: "",
    targetSetId: defaultSetId,
    uploadedPreviewUrl: "",
    isOptimizing: false,
    optimizingProgress: null,
    editingCategoryId: null,
    isAddCategoryOpen: false,
    categoryName: "",
  };
}

function resetPictureFields(state: PictureManagerFormState, defaultSetId: string): PictureManagerFormState {
  return {
    ...state,
    editingPicture: null,
    isAddPictureOpen: false,
    pictureTitle: "",
    targetSetId: defaultSetId,
    uploadedPreviewUrl: "",
  };
}

function resetCategoryFields(state: PictureManagerFormState): PictureManagerFormState {
  return {
    ...state,
    editingCategoryId: null,
    isAddCategoryOpen: false,
    categoryName: "",
  };
}

function pictureManagerFormReducer(
  state: PictureManagerFormState,
  action: PictureManagerFormAction
): PictureManagerFormState {
  switch (action.type) {
    case "SET_TAB":
      return {
        ...resetCategoryFields(resetPictureFields(state, action.defaultSetId)),
        activeTab: action.tab,
      };
    case "SET_CATEGORY_FILTER":
      return { ...state, selectedCategoryFilter: action.filter };
    case "OPEN_ADD_PICTURE":
      return {
        ...state,
        isAddPictureOpen: true,
        targetSetId: action.targetSetId ?? state.targetSetId,
      };
    case "RESET_PICTURE_FORM":
      return resetPictureFields(state, action.defaultSetId);
    case "EDIT_PICTURE":
      return {
        ...state,
        editingPicture: { setId: action.setId, picture: action.picture },
        pictureTitle: action.picture.title || "",
        targetSetId: action.setId,
        uploadedPreviewUrl: action.picture.imageUrl,
        isAddPictureOpen: true,
      };
    case "SET_PICTURE_TITLE":
      return { ...state, pictureTitle: action.title };
    case "SET_TARGET_SET_ID":
      return { ...state, targetSetId: action.setId };
    case "SET_PREVIEW_URL":
      return { ...state, uploadedPreviewUrl: action.url };
    case "SET_OPTIMIZING":
      return {
        ...state,
        isOptimizing: action.isOptimizing,
        optimizingProgress: action.progress !== undefined ? action.progress : state.optimizingProgress,
      };
    case "OPEN_ADD_CATEGORY":
      return { ...state, isAddCategoryOpen: true };
    case "RESET_CATEGORY_FORM":
      return resetCategoryFields(state);
    case "EDIT_CATEGORY":
      return {
        ...state,
        editingCategoryId: action.category.id,
        categoryName: action.category.name,
        isAddCategoryOpen: true,
      };
    case "SET_CATEGORY_NAME":
      return { ...state, categoryName: action.name };
  }
}

interface UsePictureManagerFormParams {
  sets: PictureSet[];
  onAddSet: (name: string) => PictureSet;
  onUpdateSet: (setId: string, name: string) => void;
  onAddPicture: (setId: string, imageUrl: string, title?: string) => void;
  onAddPictures?: (setId: string, items: Array<{ imageUrl: string; title?: string }>) => void;
  onUpdatePicture: (
    setId: string,
    pictureId: string,
    updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }
  ) => void;
  onImportJson: (jsonString: string) => boolean;
}

export function usePictureManagerForm({
  sets,
  onAddSet,
  onUpdateSet,
  onAddPicture,
  onAddPictures,
  onUpdatePicture,
  onImportJson,
}: UsePictureManagerFormParams) {
  const t = useT();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addImageFileInputRef = useRef<HTMLInputElement>(null);
  const defaultSetId = sets[0]?.id || "";
  const [state, dispatch] = useReducer(pictureManagerFormReducer, defaultSetId, createInitialState);
  const { message: feedback, show: showTransientFeedback } = useTransientMessage<{
    text: string;
    isError?: boolean;
  }>(3500);

  const { run: runSingleImageOptimize } = useAsyncAction(
    async (file: File) => {
      dispatch({ type: "SET_OPTIMIZING", isOptimizing: true });
      const optimizedDataUrl = await optimizeImageFile(file);
      dispatch({ type: "SET_PREVIEW_URL", url: optimizedDataUrl });
    },
    {
      errorMessage: "Failed to optimize single image:",
      onError: () => toast.error(t("errorImageOptimize")),
    }
  );

  const { run: runBulkImageOptimize } = useAsyncAction(
    async (files: FileList, destSetId: string) => {
      dispatch({ type: "SET_OPTIMIZING", isOptimizing: true, progress: { processed: 0, total: files.length } });
      const optimizedResults = await optimizeImageFiles(files, (processed, total) => {
        dispatch({ type: "SET_OPTIMIZING", isOptimizing: true, progress: { processed, total } });
      });
      if (onAddPictures) {
        onAddPictures(destSetId, optimizedResults);
      } else {
        optimizedResults.forEach((item) => onAddPicture(destSetId, item.imageUrl, item.title));
      }
    },
    {
      errorMessage: "Failed to optimize batch images:",
      onError: () => toast.error(t("errorImageOptimize")),
    }
  );

  const handleSingleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file) return;
    if (!state.pictureTitle.trim()) {
      dispatch({ type: "SET_PICTURE_TITLE", title: file.name.replace(/\.[^/.]+$/, "").trim() });
    }
    try {
      await runSingleImageOptimize(file);
    } finally {
      dispatch({ type: "SET_OPTIMIZING", isOptimizing: false });
      if (addImageFileInputRef.current) addImageFileInputRef.current.value = "";
    }
  };

  const handleBulkImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const destSetId = state.targetSetId || defaultSetId;
    if (!files || files.length === 0 || !destSetId) return;
    try {
      await runBulkImageOptimize(files, destSetId);
    } finally {
      dispatch({ type: "SET_OPTIMIZING", isOptimizing: false, progress: null });
      if (addImageFileInputRef.current) addImageFileInputRef.current.value = "";
      dispatch({ type: "RESET_PICTURE_FORM", defaultSetId });
    }
  };

  const handlePictureSubmit = (e: FormEvent) => {
    e.preventDefault();
    const destSetId = state.targetSetId || defaultSetId;
    if (!destSetId || !state.uploadedPreviewUrl) return;
    if (state.editingPicture) {
      onUpdatePicture(state.editingPicture.setId, state.editingPicture.picture.id, {
        title: state.pictureTitle.trim() || undefined,
        setId: destSetId,
      });
    } else {
      onAddPicture(destSetId, state.uploadedPreviewUrl, state.pictureTitle.trim() || undefined);
    }
    dispatch({ type: "RESET_PICTURE_FORM", defaultSetId });
  };

  const handleCategorySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!state.categoryName.trim()) return;
    if (state.editingCategoryId) {
      onUpdateSet(state.editingCategoryId, state.categoryName.trim());
    } else {
      onAddSet(state.categoryName.trim());
    }
    dispatch({ type: "RESET_CATEGORY_FORM" });
  };

  const handleImportFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportJson(content);
        showTransientFeedback({
          text: success ? t("importPicturesSuccess") : t("importPicturesFailed"),
          isError: !success,
        });
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.onerror = () => {
      console.error("Failed to read pictures import file:", reader.error);
      toast.error(t("importPicturesFailed"));
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsText(file);
  };

  return {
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
  };
}
