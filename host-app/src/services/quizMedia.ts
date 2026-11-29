import { invoke } from "@tauri-apps/api/core";
import {
  isSafeQhMediaUrl,
  QUIZ_MAX_MEDIA_BYTES,
} from "@/lib/jsonValidators";
import type { QuizMediaAsset, QuizProgram } from "@/modes/types";
import { isTauriRuntime } from "@/services/serialReceiver";
import {
  buildMediaBlobKey,
  deleteProgramMediaBlobs,
  deleteQuizMediaBlob,
  duplicateProgramMediaBlobs,
  getQuizMediaBlob,
  pruneQuizMediaBlobs,
  reconcileQuizMediaBlobDirs,
  saveQuizMediaBlob,
} from "@/services/quizStorage";
import { QuizMediaKind, QuizMediaSource } from "@/types/enums";

const UPLOAD_CHUNK_BYTES = 1024 * 1024; // 1 MiB raw binary slices

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/avif": "avif",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-m4v": "m4v",
};

const DEFAULT_EXT_BY_KIND: Record<QuizMediaKind, string> = {
  [QuizMediaKind.Image]: "png",
  [QuizMediaKind.Audio]: "mp3",
  [QuizMediaKind.Video]: "mp4",
};

const DEFAULT_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
};

export interface RawQuizMediaFileMeta {
  id?: string;
  asset_id?: string;
  assetId?: string;
  ext?: string;
  url?: string;
  mime_type?: string;
  mimeType?: string;
  file_name?: string;
  fileName?: string;
  byte_size?: number;
  byteSize?: number;
  duration_sec?: number;
  durationSec?: number;
}

export function generateQuizId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildQhMediaUrl(programId: string, assetId: string, ext: string): string {
  const cleanExt = ext.replace(/^\./, "").toLowerCase() || "bin";
  return `qhmedia://localhost/${programId}/${assetId}.${cleanExt}`;
}

export function parseQhMediaUrl(
  url: string
): { programId: string; assetId: string; ext: string } | null {
  if (!isSafeQhMediaUrl(url)) return null;
  const match = /^qhmedia:\/\/localhost\/([^/]+)\/([^/.]+)\.([a-z0-9]+)$/.exec(url.trim());
  if (!match || !match[1] || !match[2] || !match[3]) return null;
  return {
    programId: match[1],
    assetId: match[2],
    ext: match[3],
  };
}

export function getMediaFileExtension(
  fileName: string,
  mimeType: string,
  kind: QuizMediaKind
): string {
  const normalizedMime = mimeType.trim().toLowerCase().split(";")[0] ?? "";
  const fromMime = EXTENSION_BY_MIME[normalizedMime];
  if (fromMime) return fromMime;

  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx > -1 && dotIdx < fileName.length - 1) {
    const ext = fileName.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ext.length >= 2 && ext.length <= 10) return ext;
  }
  return DEFAULT_EXT_BY_KIND[kind];
}

export function isWebmMedia(fileName: string, mimeType = ""): boolean {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();
  return lowerName.endsWith(".webm") || lowerMime.includes("webm");
}

function normalizeQuizMediaMeta(
  raw: RawQuizMediaFileMeta,
  programId: string,
  kind: QuizMediaKind
): QuizMediaAsset {
  const assetId = raw.id ?? raw.asset_id ?? raw.assetId ?? generateQuizId("asset");
  const fileName = raw.file_name ?? raw.fileName ?? `${assetId}.${DEFAULT_EXT_BY_KIND[kind]}`;
  const mimeType =
    raw.mime_type ??
    raw.mimeType ??
    DEFAULT_MIME_BY_EXT[raw.ext?.toLowerCase() ?? ""] ??
    "application/octet-stream";
  const ext = raw.ext?.toLowerCase() || getMediaFileExtension(fileName, mimeType, kind);
  const url = raw.url && isSafeQhMediaUrl(raw.url) ? raw.url : buildQhMediaUrl(programId, assetId, ext);
  const byteSize = raw.byte_size ?? raw.byteSize ?? 0;
  const durationSec = raw.duration_sec ?? raw.durationSec;

  return {
    id: assetId,
    kind,
    source: QuizMediaSource.Local,
    url,
    mimeType,
    fileName,
    byteSize,
    ...(durationSec !== undefined ? { durationSec } : {}),
  };
}

/**
 * Desktop Tauri native file picker & direct Rust copy into `$APP_DATA/quiz-media/<programId>/`.
 * Returns `null` if cancelled or if running outside Tauri / on iOS (which uses `<Input type="file">` chunked upload).
 */
export async function pickAndImportQuizMedia(
  programId: string,
  kind: QuizMediaKind
): Promise<QuizMediaAsset | null> {
  if (!isTauriRuntime()) return null;
  const meta = await invoke<RawQuizMediaFileMeta | null>("pick_and_import_quiz_media", {
    programId,
    kind,
  });
  if (!meta) return null;
  return normalizeQuizMediaMeta(meta, programId, kind);
}

/**
 * Uploads a `File` selected via `<Input type="file">` into managed storage:
 * - Tauri (desktop/iOS): 1 MiB raw binary chunks via `begin_quiz_media_upload` / `write_quiz_media_chunk` / `finish_quiz_media_upload`
 * - Browser fallback: IndexedDB `media_blobs`
 */
export async function uploadQuizMediaFile(
  programId: string,
  file: File,
  kind: QuizMediaKind
): Promise<QuizMediaAsset> {
  if (file.size > QUIZ_MAX_MEDIA_BYTES) {
    throw new Error(`Media file exceeds ${QUIZ_MAX_MEDIA_BYTES} byte limit`);
  }

  const assetId = generateQuizId("asset");
  const ext = getMediaFileExtension(file.name, file.type, kind);
  const mimeType = file.type || DEFAULT_MIME_BY_EXT[ext] || "application/octet-stream";

  if (isTauriRuntime()) {
    const uploadToken = await invoke<string>("begin_quiz_media_upload", {
      programId,
      assetId,
      ext,
      expectedBytes: file.size,
      fileName: file.name,
    });

    let offset = 0;
    while (offset < file.size) {
      const end = Math.min(file.size, offset + UPLOAD_CHUNK_BYTES);
      const buffer = await file.slice(offset, end).arrayBuffer();
      await invoke("write_quiz_media_chunk", new Uint8Array(buffer), {
        headers: {
          "x-upload-token": uploadToken,
          "x-chunk-offset": String(offset),
        },
      });
      offset = end;
    }

    const meta = await invoke<RawQuizMediaFileMeta>("finish_quiz_media_upload", {
      uploadToken,
    });
    return normalizeQuizMediaMeta(meta, programId, kind);
  }

  await saveQuizMediaBlob({
    key: buildMediaBlobKey(programId, assetId),
    programId,
    assetId,
    ext,
    mimeType,
    fileName: file.name,
    byteSize: file.size,
    blob: file,
  });

  return {
    id: assetId,
    kind,
    source: QuizMediaSource.Local,
    url: buildQhMediaUrl(programId, assetId, ext),
    mimeType,
    fileName: file.name,
    byteSize: file.size,
  };
}

export async function deleteQuizMedia(programId: string, assetId: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("delete_quiz_media", { programId, assetId });
    return;
  }
  await deleteQuizMediaBlob(programId, assetId);
}

export async function pruneQuizMedia(
  programId: string,
  keepAssetIds: readonly string[]
): Promise<number> {
  if (isTauriRuntime()) {
    return await invoke<number>("prune_quiz_media", {
      programId,
      keepAssetIds: [...keepAssetIds],
    });
  }
  return await pruneQuizMediaBlobs(programId, keepAssetIds);
}

export async function deleteProgramQuizMediaDir(programId: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke<number>("prune_quiz_media", {
      programId,
      keepAssetIds: [],
    });
    return;
  }
  await deleteProgramMediaBlobs(programId);
}

export async function reconcileQuizMediaDirs(
  validProgramIds: readonly string[]
): Promise<number> {
  if (isTauriRuntime()) {
    return await invoke<number>("reconcile_quiz_media_dirs", {
      validProgramIds: [...validProgramIds],
    });
  }
  return await reconcileQuizMediaBlobDirs(validProgramIds);
}

export async function duplicateQuizMediaDir(
  srcProgramId: string,
  dstProgramId: string
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("duplicate_quiz_media_dir", { srcProgramId, dstProgramId });
    return;
  }
  await duplicateProgramMediaBlobs(srcProgramId, dstProgramId);
}

/**
 * Resolves a playable URL for local `QuizMediaAsset`:
 * - in Tauri -> `qhmedia://localhost/...`
 * - in browser fallback -> `URL.createObjectURL(blob)` with cleanup callback
 */
export async function resolveQuizMediaSrc(
  asset: QuizMediaAsset | null | undefined
): Promise<{ src: string | null; revoke?: () => void }> {
  if (!asset || asset.source !== QuizMediaSource.Local) return { src: null };
  if (!isSafeQhMediaUrl(asset.url)) {
    return { src: null };
  }
  if (isTauriRuntime()) {
    return { src: asset.url };
  }

  const parsed = parseQhMediaUrl(asset.url);
  if (!parsed) return { src: null };
  const record = await getQuizMediaBlob(parsed.programId, parsed.assetId);
  if (!record) return { src: null };
  const objectUrl = URL.createObjectURL(record.blob);
  return {
    src: objectUrl,
    revoke: () => URL.revokeObjectURL(objectUrl),
  };
}

export function collectProgramReferencedAssetIds(program: QuizProgram): string[] {
  const ids = new Set<string>();
  const addAsset = (asset?: QuizMediaAsset) => {
    if (asset && asset.source === QuizMediaSource.Local) {
      ids.add(asset.id);
    }
  };
  addAsset(program.defaultBackground);
  for (const slide of program.slides) {
    addAsset(slide.media);
    addAsset(slide.background);
    if ("revealMedia" in slide) {
      addAsset(slide.revealMedia);
    }
    if ("options" in slide && Array.isArray(slide.options)) {
      for (const opt of slide.options) {
        addAsset(opt.image);
      }
    }
  }
  return Array.from(ids);
}
