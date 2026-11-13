import { ChangeEvent, FormEvent, useReducer, useRef } from "react";
import { useTransientMessage } from "@/hooks/infra/useTransientMessage";
import { useToast } from "@/contexts/ToastContext";
import { useI18n } from "@/hooks/useI18n";
import { ManagerTabId, MovieCategory } from "@/types/enums";
import type { MovieItem, MovieList } from "@/modes/types";

export interface MovieManagerFormState {
  activeTab: string;
  editingMovieId: string | null;
  editingListId: string | null;
  isAddMovieOpen: boolean;
  isAddListOpen: boolean;
  titleEn: string;
  titleRu: string;
  categoryEn: string;
  categoryRu: string;
  mediaType: MovieCategory;
  year: number;
  emojisInput: string;
  descEn: string;
  descRu: string;
  listNameEn: string;
  listNameRu: string;
  selectedMovieIds: string[];
}

export type MovieManagerFormAction =
  | { type: "SET_TAB"; tab: string }
  | { type: "OPEN_ADD_MOVIE" }
  | { type: "OPEN_ADD_LIST" }
  | { type: "RESET_MOVIE_FORM" }
  | { type: "RESET_LIST_FORM" }
  | { type: "EDIT_MOVIE"; movie: MovieItem }
  | { type: "EDIT_LIST"; list: MovieList }
  | { type: "SET_MOVIE_FIELD"; field: "titleEn" | "titleRu" | "categoryEn" | "categoryRu" | "emojisInput" | "descEn" | "descRu"; value: string }
  | { type: "SET_MEDIA_TYPE"; value: MovieCategory }
  | { type: "SET_YEAR"; value: number }
  | { type: "SET_LIST_FIELD"; field: "listNameEn" | "listNameRu"; value: string }
  | { type: "TOGGLE_MOVIE_IN_LIST"; id: string };

function createInitialState(): MovieManagerFormState {
  return {
    activeTab: ManagerTabId.Movies,
    editingMovieId: null,
    editingListId: null,
    isAddMovieOpen: false,
    isAddListOpen: false,
    titleEn: "",
    titleRu: "",
    categoryEn: "",
    categoryRu: "",
    mediaType: MovieCategory.Movie,
    year: new Date().getFullYear(),
    emojisInput: "",
    descEn: "",
    descRu: "",
    listNameEn: "",
    listNameRu: "",
    selectedMovieIds: [],
  };
}

function resetMovieFields(state: MovieManagerFormState): MovieManagerFormState {
  return {
    ...state,
    editingMovieId: null,
    isAddMovieOpen: false,
    titleEn: "",
    titleRu: "",
    categoryEn: "",
    categoryRu: "",
    mediaType: MovieCategory.Movie,
    year: new Date().getFullYear(),
    emojisInput: "",
    descEn: "",
    descRu: "",
  };
}

function resetListFields(state: MovieManagerFormState): MovieManagerFormState {
  return {
    ...state,
    editingListId: null,
    isAddListOpen: false,
    listNameEn: "",
    listNameRu: "",
    selectedMovieIds: [],
  };
}

function movieManagerFormReducer(
  state: MovieManagerFormState,
  action: MovieManagerFormAction
): MovieManagerFormState {
  switch (action.type) {
    case "SET_TAB":
      return { ...resetListFields(resetMovieFields(state)), activeTab: action.tab };
    case "OPEN_ADD_MOVIE":
      return { ...state, isAddMovieOpen: true };
    case "OPEN_ADD_LIST":
      return { ...state, isAddListOpen: true };
    case "RESET_MOVIE_FORM":
      return resetMovieFields(state);
    case "RESET_LIST_FORM":
      return resetListFields(state);
    case "EDIT_MOVIE": {
      const m = action.movie;
      const mediaType =
        m.type === MovieCategory.Series
          ? MovieCategory.Series
          : m.type === MovieCategory.Cartoon
            ? MovieCategory.Cartoon
            : MovieCategory.Movie;
      return {
        ...state,
        editingMovieId: m.id,
        isAddMovieOpen: true,
        titleEn: m.title_en || m.title,
        titleRu: m.title_ru || m.title,
        categoryEn: m.category || "",
        categoryRu: m.category_ru || m.category || "",
        mediaType,
        year: m.year || new Date().getFullYear(),
        emojisInput: (m.emojis || []).join(" "),
        descEn: m.description_en || "",
        descRu: m.description_ru || "",
      };
    }
    case "EDIT_LIST":
      return {
        ...state,
        editingListId: action.list.id,
        isAddListOpen: true,
        listNameEn: action.list.name,
        listNameRu: action.list.name_ru || action.list.name,
        selectedMovieIds: action.list.movieIds || [],
      };
    case "SET_MOVIE_FIELD":
      return { ...state, [action.field]: action.value };
    case "SET_MEDIA_TYPE":
      return { ...state, mediaType: action.value };
    case "SET_YEAR":
      return { ...state, year: action.value };
    case "SET_LIST_FIELD":
      return { ...state, [action.field]: action.value };
    case "TOGGLE_MOVIE_IN_LIST":
      return {
        ...state,
        selectedMovieIds: state.selectedMovieIds.includes(action.id)
          ? state.selectedMovieIds.filter((mId) => mId !== action.id)
          : [...state.selectedMovieIds, action.id],
      };
  }
}

interface UseMovieManagerFormParams {
  onAddMovie: (movie: Omit<MovieItem, "id">) => void;
  onUpdateMovie: (movie: MovieItem) => void;
  onCreateCustomList: (name: string, movieIds: string[], name_ru?: string) => void;
  onUpdateCustomList: (list: MovieList) => void;
  onImportJson: (jsonString: string) => boolean;
}

export function useMovieManagerForm({
  onAddMovie,
  onUpdateMovie,
  onCreateCustomList,
  onUpdateCustomList,
  onImportJson,
}: UseMovieManagerFormParams) {
  const { t } = useI18n();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, dispatch] = useReducer(movieManagerFormReducer, undefined, createInitialState);
  const { message: feedback, show: showTransientFeedback } = useTransientMessage<{
    text: string;
    isError?: boolean;
  }>(3500);

  const handleMovieSubmit = (e: FormEvent) => {
    e.preventDefault();
    if ((!state.titleEn.trim() && !state.titleRu.trim()) || !state.emojisInput.trim()) return;

    const emojiList = state.emojisInput.trim().split(/\s+/).filter((s) => s.length > 0);
    const mainTitle = state.titleEn.trim() || state.titleRu.trim();
    const mainCategory =
      state.categoryEn.trim() || state.categoryRu.trim() || t("newCategoryDefault");
    const payload = {
      title: mainTitle,
      title_en: state.titleEn.trim() || mainTitle,
      title_ru: state.titleRu.trim() || mainTitle,
      category: mainCategory,
      category_ru: state.categoryRu.trim() || mainCategory,
      type: state.mediaType,
      year: Number(state.year) || new Date().getFullYear(),
      emojis: emojiList,
      description_en: state.descEn.trim() || undefined,
      description_ru: state.descRu.trim() || undefined,
    };

    if (state.editingMovieId) {
      onUpdateMovie({ id: state.editingMovieId, ...payload });
    } else {
      onAddMovie(payload);
    }
    dispatch({ type: "RESET_MOVIE_FORM" });
  };

  const handleListSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!state.listNameEn.trim() && !state.listNameRu.trim()) return;
    const name = state.listNameEn.trim() || state.listNameRu.trim();
    const nameRu = state.listNameRu.trim() || name;

    if (state.editingListId) {
      onUpdateCustomList({
        id: state.editingListId,
        name,
        name_ru: nameRu,
        movieIds: state.selectedMovieIds,
      });
    } else {
      onCreateCustomList(name, state.selectedMovieIds, nameRu);
    }
    dispatch({ type: "RESET_LIST_FORM" });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportJson(content);
        showTransientFeedback({
          text: success ? t("importSuccess") : t("importFailed"),
          isError: !success,
        });
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.onerror = () => {
      console.error("Failed to read movies import file:", reader.error);
      toast.error(t("importFailed"));
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  return {
    state,
    dispatch,
    feedback,
    fileInputRef,
    handleMovieSubmit,
    handleListSubmit,
    handleFileUpload,
  };
}
