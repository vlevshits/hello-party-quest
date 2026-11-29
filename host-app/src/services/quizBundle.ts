import { invoke } from "@tauri-apps/api/core";
import {
  isSafeBundleMediaPath,
  QUIZ_MAX_ARCHIVE_ENTRIES,
  QUIZ_MAX_BUNDLE_UNCOMPRESSED_BYTES,
  QUIZ_MAX_MANIFEST_BYTES,
  QUIZ_MAX_MEDIA_BYTES,
  type QuizBundleManifestPayload,
  validateQuizManifest,
  validateQuizProgram,
} from "@/lib/jsonValidators";
import type { QuizMediaAsset, QuizProgram, QuizSlide } from "@/modes/types";
import {
  buildQhMediaUrl,
  generateQuizId,
  getMediaFileExtension,
  parseQhMediaUrl,
} from "@/services/quizMedia";
import { buildMediaBlobKey, getQuizMediaBlob, saveQuizMediaBlob } from "@/services/quizStorage";
import { isTauriRuntime } from "@/services/serialReceiver";
import { QuizMediaSource, QuizSlideType } from "@/types/enums";

let pendingDownloadRevokeTimer: ReturnType<typeof setTimeout> | null = null;

export interface RawQuizImportedBundle {
  programId?: string;
  program_id?: string;
  manifest?: unknown;
  media?: unknown[];
  mediaUrls?: Record<string, string>;
  program?: unknown;
  manifest_json?: string;
  manifestJson?: string;
}

export function slugifyQuizTitle(title: string): string {
  const ascii = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return ascii || "quiz-pack";
}

function rewriteSlideAssets(
  slide: QuizSlide,
  rewriteAsset: (asset: QuizMediaAsset) => QuizMediaAsset | undefined
): QuizSlide {
  if (slide.type === QuizSlideType.Info) {
    const media = slide.media ? rewriteAsset(slide.media) : undefined;
    const background = slide.background ? rewriteAsset(slide.background) : undefined;
    const { media: _oldMedia, background: _oldBg, ...rest } = slide;
    return {
      ...rest,
      ...(media ? { media } : {}),
      ...(background ? { background } : {}),
    };
  }
  const media = slide.media ? rewriteAsset(slide.media) : undefined;
  const background = slide.background ? rewriteAsset(slide.background) : undefined;
  const revealMedia = slide.revealMedia ? rewriteAsset(slide.revealMedia) : undefined;
  const {
    media: _oldMedia,
    background: _oldBg,
    revealMedia: _oldReveal,
    options: oldOptions,
    ...rest
  } = slide;
  return {
    ...rest,
    ...(media ? { media } : {}),
    ...(background ? { background } : {}),
    ...(revealMedia ? { revealMedia } : {}),
    ...(oldOptions
      ? {
          options: oldOptions.map((opt) => {
            const image = opt.image ? rewriteAsset(opt.image) : undefined;
            const { image: _oldImg, ...optRest } = opt;
            return {
              ...optRest,
              ...(image ? { image } : {}),
            };
          }),
        }
      : {}),
  };
}

function rewriteProgramAssets(
  program: QuizProgram,
  rewriteAsset: (asset: QuizMediaAsset) => QuizMediaAsset | undefined
): QuizProgram {
  const { defaultBackground: oldDefaultBg, ...rest } = program;
  const defaultBackground = oldDefaultBg ? rewriteAsset(oldDefaultBg) : undefined;
  return {
    ...rest,
    ...(defaultBackground ? { defaultBackground } : {}),
    slides: program.slides.map((slide) => rewriteSlideAssets(slide, rewriteAsset)),
  };
}

function collectProgramLocalAssets(program: QuizProgram): QuizMediaAsset[] {
  const assets: QuizMediaAsset[] = [];
  if (program.defaultBackground) {
    assets.push(program.defaultBackground);
  }
  for (const slide of program.slides) {
    if (slide.media) assets.push(slide.media);
    if (slide.background) assets.push(slide.background);
    if (slide.type === QuizSlideType.Question) {
      if (slide.revealMedia) assets.push(slide.revealMedia);
      slide.options?.forEach((opt) => {
        if (opt.image) assets.push(opt.image);
      });
    }
  }
  return assets;
}

/**
 * Strips any `Local` media asset whose URL is not strictly scoped to `qhmedia://localhost/<targetProgramId>/...`,
 * preventing crafted `.qhquiz` manifests from smuggling references to other local programs.
 */
export function stripForeignLocalMedia(
  program: QuizProgram,
  targetProgramId: string
): QuizProgram {
  const expectedPrefix = `qhmedia://localhost/${targetProgramId}/`;
  return rewriteProgramAssets(program, (asset) => {
    if (asset.source !== QuizMediaSource.Local) return asset;
    return asset.url.startsWith(expectedPrefix) ? asset : undefined;
  });
}

export function buildQuizBundleManifest(program: QuizProgram): QuizBundleManifestPayload {
  const rewrittenProgram = rewriteProgramAssets(
    { ...program, isBuiltIn: false },
    (asset) => {
      if (asset.source !== QuizMediaSource.Local) return asset;
      const parsed = parseQhMediaUrl(asset.url);
      const ext =
        parsed?.ext || getMediaFileExtension(asset.fileName, asset.mimeType, asset.kind);
      return {
        ...asset,
        url: `media/${asset.id}.${ext}`,
      };
    }
  );

  return {
    schemaVersion: "1.0",
    exportedAt: Date.now(),
    program: rewrittenProgram,
  };
}

function isUnsafeArchiveEntryName(name: string): boolean {
  if (!name || name.includes("..") || name.includes("\\") || name.includes("\0")) {
    return true;
  }
  if (name.startsWith("/")) return true;
  if (name === "manifest.json") return false;
  return !isSafeBundleMediaPath(name);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  if (pendingDownloadRevokeTimer !== null) {
    clearTimeout(pendingDownloadRevokeTimer);
  }
  pendingDownloadRevokeTimer = setTimeout(() => {
    URL.revokeObjectURL(url);
    pendingDownloadRevokeTimer = null;
  }, 10_000);
}

/**
 * Exports a `QuizProgram` and its referenced local media into a `.qhquiz` ZIP bundle.
 * Returns `true` if saved/shared, `false` if cancelled by user.
 */
export async function exportQuizBundle(program: QuizProgram): Promise<boolean> {
  const slug = slugifyQuizTitle(program.title);

  if (isTauriRuntime()) {
    const envelope: QuizBundleManifestPayload = {
      schemaVersion: "1.0",
      exportedAt: Date.now(),
      program: {
        ...program,
        isBuiltIn: false,
      },
    };
    const programJson = JSON.stringify(envelope);
    return await invoke<boolean>("export_quiz_bundle", { programJson, slug });
  }

  const { zipSync, strToU8 } = await import("fflate");
  const manifest = buildQuizBundleManifest(program);
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 | 6 }]> = {
    "manifest.json": [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }],
  };

  for (const asset of collectProgramLocalAssets(program)) {
    if (asset.source !== QuizMediaSource.Local) continue;
    const parsed = parseQhMediaUrl(asset.url);
    const sourceProgramId = parsed?.programId ?? program.id;
    const ext =
      parsed?.ext || getMediaFileExtension(asset.fileName, asset.mimeType, asset.kind);
    const entryName = `media/${asset.id}.${ext}`;
    if (entryName in files) continue;

    const blobRecord = await getQuizMediaBlob(sourceProgramId, asset.id);
    if (!blobRecord) continue;
    const bytes = new Uint8Array(await blobRecord.blob.arrayBuffer());
    files[entryName] = [bytes, { level: 0 }];
  }

  const zipped = zipSync(files);
  const zipArrayBuffer = zipped.buffer.slice(
    zipped.byteOffset,
    zipped.byteOffset + zipped.byteLength
  ) as ArrayBuffer;
  const bundleBlob = new Blob([zipArrayBuffer], { type: "application/zip" });
  triggerBlobDownload(bundleBlob, `${slug}.qhquiz`);
  return true;
}

/**
 * Imports a `.qhquiz` ZIP bundle:
 * - Tauri runtime (without `file`): invokes native `import_quiz_bundle` picker & extraction
 * - Browser fallback (with `file` from `<Input type="file">`): unzips via dynamic `fflate` into IndexedDB
 */
export async function importQuizBundle(file?: File): Promise<QuizProgram | null> {
  if (isTauriRuntime() && !file) {
    const raw = await invoke<RawQuizImportedBundle | null>("import_quiz_bundle");
    if (!raw) return null;

    const now = Date.now();
    const targetProgramId = raw.programId ?? raw.program_id ?? generateQuizId("quiz");

    if (raw.manifest !== undefined && raw.manifest !== null) {
      const manifest = validateQuizManifest(raw.manifest);
      const parsedProgram = manifest?.program ?? validateQuizProgram(raw.manifest);
      if (!parsedProgram) {
        throw new Error("Invalid manifest payload returned by import_quiz_bundle");
      }
      return stripForeignLocalMedia(
        {
          ...parsedProgram,
          id: targetProgramId,
          isBuiltIn: false,
          updatedAt: now,
        },
        targetProgramId
      );
    }

    if (raw.program) {
      const validated = validateQuizProgram(raw.program);
      if (!validated) {
        throw new Error("Invalid program payload returned by import_quiz_bundle");
      }
      return stripForeignLocalMedia(
        {
          ...validated,
          id: targetProgramId,
          isBuiltIn: false,
          updatedAt: now,
        },
        targetProgramId
      );
    }

    const manifestJson = raw.manifest_json ?? raw.manifestJson;
    if (typeof manifestJson === "string") {
      const parsed: unknown = JSON.parse(manifestJson);
      const manifest = validateQuizManifest(parsed);
      if (!manifest) {
        throw new Error("Invalid manifest.json in imported .qhquiz bundle");
      }
      const rewritten = rewriteProgramAssets(
        {
          ...manifest.program,
          id: targetProgramId,
          isBuiltIn: false,
          updatedAt: now,
        },
        (asset) => {
          if (asset.source !== QuizMediaSource.Local) return asset;
          const ext = getMediaFileExtension(asset.fileName, asset.mimeType, asset.kind);
          return {
            ...asset,
            url: buildQhMediaUrl(targetProgramId, asset.id, ext),
          };
        }
      );
      return stripForeignLocalMedia(rewritten, targetProgramId);
    }

    throw new Error("Empty payload returned by import_quiz_bundle");
  }

  if (!file) {
    return null;
  }

  const { unzipSync, strFromU8 } = await import("fflate");
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const entries = unzipSync(rawBytes);
  const entryNames = Object.keys(entries);

  if (entryNames.length === 0 || entryNames.length > QUIZ_MAX_ARCHIVE_ENTRIES) {
    throw new Error("Archive entry count invalid or exceeds limit");
  }

  let totalUncompressedBytes = 0;
  for (const name of entryNames) {
    if (isUnsafeArchiveEntryName(name)) {
      throw new Error(`Unsafe archive entry path: ${name}`);
    }
    const bytes = entries[name];
    if (!bytes) continue;
    totalUncompressedBytes += bytes.byteLength;
    if (totalUncompressedBytes > QUIZ_MAX_BUNDLE_UNCOMPRESSED_BYTES) {
      throw new Error("Archive uncompressed size exceeds 1 GiB limit");
    }
    if (name === "manifest.json" && bytes.byteLength > QUIZ_MAX_MANIFEST_BYTES) {
      throw new Error("manifest.json exceeds 10 MiB limit");
    }
    if (name.startsWith("media/") && bytes.byteLength > QUIZ_MAX_MEDIA_BYTES) {
      throw new Error(`Media entry ${name} exceeds 250 MiB limit`);
    }
  }

  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) {
    throw new Error("Missing manifest.json in .qhquiz bundle");
  }

  const parsedManifestJson: unknown = JSON.parse(strFromU8(manifestBytes));
  const manifest = validateQuizManifest(parsedManifestJson);
  if (!manifest) {
    throw new Error("Invalid manifest.json schema in .qhquiz bundle");
  }

  const newProgramId = generateQuizId("quiz");
  const now = Date.now();

  for (const asset of collectProgramLocalAssets(manifest.program)) {
    if (asset.source !== QuizMediaSource.Local) continue;
    const entryBytes = entries[asset.url];
    if (!entryBytes) continue;
    const ext = getMediaFileExtension(asset.fileName, asset.mimeType, asset.kind);
    const blobCopy = entryBytes.buffer.slice(
      entryBytes.byteOffset,
      entryBytes.byteOffset + entryBytes.byteLength
    ) as ArrayBuffer;
    await saveQuizMediaBlob({
      key: buildMediaBlobKey(newProgramId, asset.id),
      programId: newProgramId,
      assetId: asset.id,
      ext,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      byteSize: entryBytes.byteLength,
      blob: new Blob([blobCopy], { type: asset.mimeType || "application/octet-stream" }),
    });
  }

  const importedProgram = rewriteProgramAssets(
    {
      ...manifest.program,
      id: newProgramId,
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
    },
    (asset) => {
      if (asset.source !== QuizMediaSource.Local) return asset;
      if (!entries[asset.url]) return undefined;
      const ext = getMediaFileExtension(asset.fileName, asset.mimeType, asset.kind);
      return {
        ...asset,
        url: buildQhMediaUrl(newProgramId, asset.id, ext),
      };
    }
  );

  return stripForeignLocalMedia(importedProgram, newProgramId);
}
