import { useMemo } from "react";
import { StorageKey } from "../types/enums";
import {
  booleanCodec,
  clampedNumberCodec,
  nullableStringCodec,
  stringCodec,
} from "../lib/storage";
import { usePersistentState } from "./infra/usePersistentState";

const ZOOM_CODEC = clampedNumberCodec(1, 3, 2);
const TITLE_CODEC = stringCodec("");
const BG_CODEC = nullableStringCodec();
const SHOW_HEADER_CODEC = booleanCodec(true);
const SHOW_FOOTER_CODEC = booleanCodec(true);
const SYNC_OPTS = { sync: true } as const;

export function useProjectorSettings() {
  const [zoom, setZoom] = usePersistentState(StorageKey.ProjectorZoom, ZOOM_CODEC, SYNC_OPTS);
  const [title, setTitle] = usePersistentState(StorageKey.ProjectorTitle, TITLE_CODEC, SYNC_OPTS);
  const [bgImage, setBgImage] = usePersistentState(StorageKey.ProjectorBg, BG_CODEC, SYNC_OPTS);
  const [showHeader, setShowHeader] = usePersistentState(
    StorageKey.ProjectorShowHeader,
    SHOW_HEADER_CODEC,
    SYNC_OPTS
  );
  const [showFooter, setShowFooter] = usePersistentState(
    StorageKey.ProjectorShowFooter,
    SHOW_FOOTER_CODEC,
    SYNC_OPTS
  );

  return useMemo(
    () => ({
      zoom,
      setZoom,
      title,
      setTitle,
      bgImage,
      setBgImage,
      showHeader,
      setShowHeader,
      showFooter,
      setShowFooter,
    }),
    [
      zoom,
      setZoom,
      title,
      setTitle,
      bgImage,
      setBgImage,
      showHeader,
      setShowHeader,
      showFooter,
      setShowFooter,
    ]
  );
}
