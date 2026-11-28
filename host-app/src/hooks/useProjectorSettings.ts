import { useMemo } from "react";
import { ProjectorColumns, StorageKey } from "../types/enums";
import {
  booleanCodec,
  clampedNumberCodec,
  enumCodec,
  nullableStringCodec,
  stringCodec,
} from "../lib/storage";
import { usePersistentState } from "./infra/usePersistentState";

const ZOOM_CODEC = clampedNumberCodec(1, 3, 2);
const TITLE_CODEC = stringCodec("");
const BG_CODEC = nullableStringCodec();
const SHOW_HEADER_CODEC = booleanCodec(true);
const SHOW_FOOTER_CODEC = booleanCodec(true);
const COLUMNS_CODEC = enumCodec(Object.values(ProjectorColumns), ProjectorColumns.Auto);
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
  const [columns, setColumns] = usePersistentState(
    StorageKey.ProjectorColumns,
    COLUMNS_CODEC,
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
      columns,
      setColumns,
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
      columns,
      setColumns,
    ]
  );
}
