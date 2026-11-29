import { readStorage, writeStorage } from "@/lib/storage";
import { validateQuizProgramsList } from "@/lib/jsonValidators";
import type { QuizProgram } from "@/modes/types";
import { StorageKey } from "@/types/enums";

const DB_NAME = StorageKey.QuizDbName;
const DB_VERSION = 1;
const PROGRAMS_STORE = "programs";
const META_STORE = "meta";
const MEDIA_BLOBS_STORE = "media_blobs";
const MEDIA_PROGRAM_INDEX = "by_program";

export const QUIZ_META_SEEDED_KEY = "seeded_v1";
export const QUIZ_META_SCHEMA_KEY = "schema_version";
export const QUIZ_SCHEMA_VERSION = 1;

export interface QuizMediaBlobRecord {
  key: string; // "<programId>/<assetId>"
  programId: string;
  assetId: string;
  ext: string;
  mimeType: string;
  fileName: string;
  byteSize: number;
  blob: Blob;
}

export function openQuizDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(PROGRAMS_STORE)) {
        db.createObjectStore(PROGRAMS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(MEDIA_STORE_FALLBACK_GUARD(META_STORE));
      }
      if (!db.objectStoreNames.contains(MEDIA_BLOBS_STORE)) {
        const mediaStore = db.createObjectStore(MEDIA_BLOBS_STORE, { keyPath: "key" });
        mediaStore.createIndex(MEDIA_PROGRAM_INDEX, "programId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open quiz IndexedDB"));
  });
}

function MEDIA_STORE_FALLBACK_GUARD(name: string): string {
  return name;
}

function readFallbackPrograms(): QuizProgram[] {
  const raw = readStorage(StorageKey.QuizProgramsFallback);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return validateQuizProgramsList(parsed) ?? [];
  } catch {
    return [];
  }
}

function writeFallbackPrograms(programs: QuizProgram[]): void {
  writeStorage(StorageKey.QuizProgramsFallback, JSON.stringify(programs));
}

export async function getQuizMeta<T = unknown>(key: string): Promise<T | null> {
  try {
    const db = await openQuizDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(META_STORE, "readonly");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(META_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function setQuizMeta<T = unknown>(key: string, value: T): Promise<void> {
  try {
    const db = await openQuizDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, "readwrite");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(META_STORE).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[quizStorage] Failed to write quiz meta:", err);
  }
}

export async function loadQuizPrograms(): Promise<QuizProgram[]> {
  try {
    const db = await openQuizDatabase();
    const records = await new Promise<QuizProgram[]>((resolve, reject) => {
      const tx = db.transaction(PROGRAMS_STORE, "readonly");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(PROGRAMS_STORE).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(validateQuizProgramsList(list) ?? []);
      };
      req.onerror = () => reject(req.error);
    });
    if (records.length > 0) {
      return records.sort((a, b) => a.createdAt - b.createdAt);
    }
  } catch (err) {
    console.warn("[quizStorage] IndexedDB load failed, falling back to storage:", err);
  }
  return readFallbackPrograms().sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveQuizProgram(program: QuizProgram): Promise<void> {
  try {
    const db = await openQuizDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROGRAMS_STORE, "readwrite");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(PROGRAMS_STORE).put(program);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[quizStorage] Failed to persist quiz program to IndexedDB:", err);
  }

  const currentFallback = readFallbackPrograms();
  const idx = currentFallback.findIndex((p) => p.id === program.id);
  const nextFallback =
    idx >= 0
      ? currentFallback.map((p) => (p.id === program.id ? program : p))
      : [...currentFallback, program];
  writeFallbackPrograms(nextFallback);
}

export async function saveAllQuizPrograms(programs: QuizProgram[]): Promise<void> {
  try {
    const db = await openQuizDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROGRAMS_STORE, "readwrite");
      const store = tx.objectStore(PROGRAMS_STORE);
      store.clear();
      for (const program of programs) {
        store.put(program);
      }
      tx.onabort = () => db.close();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch (err) {
    console.warn("[quizStorage] Failed to save all quiz programs to IndexedDB:", err);
  }
  writeFallbackPrograms(programs);
}

export async function deleteQuizProgramRecord(programId: string): Promise<void> {
  try {
    const db = await openQuizDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROGRAMS_STORE, "readwrite");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(PROGRAMS_STORE).delete(programId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[quizStorage] Failed to delete quiz program from IndexedDB:", err);
  }

  const nextFallback = readFallbackPrograms().filter((p) => p.id !== programId);
  writeFallbackPrograms(nextFallback);
}

/**
 * Loads existing programs or seeds built-in demo programs on first launch (`!meta.seeded_v1`).
 */
export async function ensureQuizProgramsSeeded(
  buildDefaults: () => QuizProgram[]
): Promise<QuizProgram[]> {
  const existing = await loadQuizPrograms();
  if (existing.length > 0) {
    return existing;
  }

  const seededFlag = await getQuizMeta<boolean>(QUIZ_META_SEEDED_KEY);
  if (seededFlag === true) {
    return [];
  }

  const defaults = buildDefaults();
  await saveAllQuizPrograms(defaults);
  await setQuizMeta(QUIZ_META_SEEDED_KEY, true);
  await setQuizMeta(QUIZ_META_SCHEMA_KEY, QUIZ_SCHEMA_VERSION);
  return defaults;
}

export function buildMediaBlobKey(programId: string, assetId: string): string {
  return `${programId}/${assetId}`;
}

export async function saveQuizMediaBlob(record: QuizMediaBlobRecord): Promise<void> {
  const db = await openQuizDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_BLOBS_STORE, "readwrite");
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
    tx.onabort = () => db.close();
    const req = tx.objectStore(MEDIA_BLOBS_STORE).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getQuizMediaBlob(
  programId: string,
  assetId: string
): Promise<QuizMediaBlobRecord | null> {
  try {
    const db = await openQuizDatabase();
    return await new Promise<QuizMediaBlobRecord | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_BLOBS_STORE, "readonly");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(MEDIA_BLOBS_STORE).get(buildMediaBlobKey(programId, assetId));
      req.onsuccess = () => resolve((req.result as QuizMediaBlobRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function listProgramMediaBlobs(programId: string): Promise<QuizMediaBlobRecord[]> {
  try {
    const db = await openQuizDatabase();
    return await new Promise<QuizMediaBlobRecord[]>((resolve, reject) => {
      const tx = db.transaction(MEDIA_BLOBS_STORE, "readonly");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const index = tx.objectStore(MEDIA_BLOBS_STORE).index(MEDIA_PROGRAM_INDEX);
      const req = index.getAll(programId);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as QuizMediaBlobRecord[]) : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteQuizMediaBlob(programId: string, assetId: string): Promise<void> {
  try {
    const db = await openQuizDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_BLOBS_STORE, "readwrite");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(MEDIA_BLOBS_STORE).delete(buildMediaBlobKey(programId, assetId));
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[quizStorage] Failed to delete media blob:", err);
  }
}

export async function pruneQuizMediaBlobs(
  programId: string,
  keepAssetIds: readonly string[]
): Promise<number> {
  const keepSet = new Set(keepAssetIds);
  const existing = await listProgramMediaBlobs(programId);
  const toDelete = existing.filter((rec) => !keepSet.has(rec.assetId));
  for (const rec of toDelete) {
    await deleteQuizMediaBlob(programId, rec.assetId);
  }
  return toDelete.length;
}

export async function deleteProgramMediaBlobs(programId: string): Promise<void> {
  const existing = await listProgramMediaBlobs(programId);
  for (const rec of existing) {
    await deleteQuizMediaBlob(programId, rec.assetId);
  }
}

export async function duplicateProgramMediaBlobs(
  srcProgramId: string,
  dstProgramId: string
): Promise<void> {
  const existing = await listProgramMediaBlobs(srcProgramId);
  for (const rec of existing) {
    await saveQuizMediaBlob({
      ...rec,
      key: buildMediaBlobKey(dstProgramId, rec.assetId),
      programId: dstProgramId,
    });
  }
}

export async function reconcileQuizMediaBlobDirs(
  validProgramIds: readonly string[]
): Promise<number> {
  const validSet = new Set(validProgramIds);
  try {
    const db = await openQuizDatabase();
    const allRecords = await new Promise<QuizMediaBlobRecord[]>((resolve, reject) => {
      const tx = db.transaction(MEDIA_BLOBS_STORE, "readonly");
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
      const req = tx.objectStore(MEDIA_BLOBS_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as QuizMediaBlobRecord[]) : []);
      req.onerror = () => reject(req.error);
    });
    const orphaned = allRecords.filter((rec) => !validSet.has(rec.programId));
    for (const rec of orphaned) {
      await deleteQuizMediaBlob(rec.programId, rec.assetId);
    }
    return orphaned.length;
  } catch {
    return 0;
  }
}
