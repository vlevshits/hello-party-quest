import { useCallback, Dispatch, SetStateAction, MutableRefObject } from "react";
import { PictureItem, PictureSet, MovieCategory } from "../types";
import { getCurrentLanguage, getTranslation } from "../../hooks/useI18n";
import { exportJsonFile } from "../../lib/exportJson";
import { validateImportedPictureSets, isSafeImageUrl } from "../../lib/jsonValidators";
import { savePictureSets } from "../../services/pictureStorage";

interface UsePictureCatalogActionsOptions {
  sets: PictureSet[];
  setSetsState: Dispatch<SetStateAction<PictureSet[]>>;
  activeSetId: string;
  setActiveSetIdState: (setId: string) => void;
  isHydratedRef: MutableRefObject<boolean>;
}

export function usePictureCatalogActions({
  sets,
  setSetsState,
  activeSetId,
  setActiveSetIdState,
  isHydratedRef,
}: UsePictureCatalogActionsOptions) {
  const addPictureSet = useCallback(
    (name: string): PictureSet => {
      const fallbackName = getTranslation(getCurrentLanguage(), "newCategoryDefault");
      const newSet: PictureSet = {
        id: `set-${Date.now()}`,
        name: name.trim() || fallbackName,
        items: [],
      };
      setSetsState((prev) => [...prev, newSet]);
      return newSet;
    },
    [setSetsState]
  );

  const updatePictureSet = useCallback(
    (setId: string, name: string) => {
      setSetsState((prev) =>
        prev.map((s) => (s.id === setId ? { ...s, name: name.trim() || s.name } : s))
      );
    },
    [setSetsState]
  );

  const deletePictureSet = useCallback(
    (setId: string) => {
      setSetsState((prev) => prev.filter((s) => s.id !== setId));
      if (activeSetId === setId) {
        setActiveSetIdState(MovieCategory.All);
      }
    },
    [activeSetId, setActiveSetIdState, setSetsState]
  );

  const addPictureToSet = useCallback(
    (setId: string, imageUrl: string, title?: string) => {
      if (!isSafeImageUrl(imageUrl)) return;
      const newPicture: PictureItem = {
        id: `pic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        setId,
        imageUrl,
        title: title?.trim() || undefined,
        zoomPoint: { x: 50, y: 50 },
      };

      setSetsState((prev) =>
        prev.map((s) => (s.id === setId ? { ...s, items: [...s.items, newPicture] } : s))
      );
    },
    [setSetsState]
  );

  const addPicturesToSet = useCallback(
    (setId: string, items: Array<{ imageUrl: string; title?: string }>) => {
      const safeItems = items.filter((item) => isSafeImageUrl(item.imageUrl));
      if (safeItems.length === 0) return;

      const newPictures: PictureItem[] = safeItems.map((item, idx) => ({
        id: `pic-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        setId,
        imageUrl: item.imageUrl,
        title: item.title?.trim() || undefined,
        zoomPoint: { x: 50, y: 50 },
      }));

      setSetsState((prev) =>
        prev.map((s) => (s.id === setId ? { ...s, items: [...s.items, ...newPictures] } : s))
      );
    },
    [setSetsState]
  );

  const updatePictureInSet = useCallback(
    (
      setId: string,
      pictureId: string,
      updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }
    ) => {
      setSetsState((prev) => {
        const sourceSet = prev.find((s) => s.id === setId);
        const pic = sourceSet?.items.find((p) => p.id === pictureId);
        if (!pic) return prev;

        const newTargetSetId = updates.setId || setId;
        const updatedPic: PictureItem = {
          ...pic,
          title: updates.title !== undefined ? updates.title.trim() || undefined : pic.title,
          setId: newTargetSetId,
          zoomPoint: updates.zoomPoint || pic.zoomPoint,
        };

        if (newTargetSetId === setId) {
          return prev.map((s) =>
            s.id === setId
              ? { ...s, items: s.items.map((p) => (p.id === pictureId ? updatedPic : p)) }
              : s
          );
        }

        return prev.map((s) => {
          if (s.id === setId) {
            return { ...s, items: s.items.filter((p) => p.id !== pictureId) };
          }
          if (s.id === newTargetSetId) {
            return { ...s, items: [...s.items, updatedPic] };
          }
          return s;
        });
      });
    },
    [setSetsState]
  );

  const removePictureFromSet = useCallback(
    (setId: string, pictureId: string) => {
      setSetsState((prev) =>
        prev.map((s) =>
          s.id === setId ? { ...s, items: s.items.filter((item) => item.id !== pictureId) } : s
        )
      );
    },
    [setSetsState]
  );

  const exportSetsToJson = useCallback(async () => {
    const jsonString = JSON.stringify(sets, null, 2);
    const fileName = `quest_hub_picture_sets_${Date.now()}.json`;
    await exportJsonFile(fileName, jsonString);
  }, [sets]);

  const importSetsFromJson = useCallback(
    (jsonString: string): boolean => {
      try {
        const parsed: unknown = JSON.parse(jsonString);
        const validated = validateImportedPictureSets(parsed);
        if (!validated) return false;
        isHydratedRef.current = true;
        setSetsState(validated);
        savePictureSets(validated).catch(console.error);
        return true;
      } catch (e) {
        console.error("Failed to import picture sets JSON:", e);
        return false;
      }
    },
    [isHydratedRef, setSetsState]
  );

  return {
    addPictureSet,
    updatePictureSet,
    deletePictureSet,
    addPictureToSet,
    addPicturesToSet,
    updatePictureInSet,
    removePictureFromSet,
    exportSetsToJson,
    importSetsFromJson,
  };
}

