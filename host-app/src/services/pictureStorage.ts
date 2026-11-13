import { PictureSet } from "../modes/types";
import { StorageKey } from "../types/enums";

const DB_NAME = StorageKey.PictureDbName;
const DB_VERSION = 1;
const STORE_NAME = "picture_store";
const SETS_KEY = "picture_sets_v1";
const LEGACY_STORAGE_KEY = StorageKey.GuessPictureSets;

/**
 * Opens and returns the IndexedDB instance for Picture Storage.
 */
function openPictureDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB is not supported in this environment"));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/**
 * Loads picture sets from IndexedDB.
 * Gracefully migrates from localStorage if IndexedDB is empty, or falls back to default sets.
 */
export async function loadPictureSets(defaultSets: PictureSet[]): Promise<PictureSet[]> {
  try {
    const db = await openPictureDatabase();
    const sets = await new Promise<PictureSet[] | null>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => db.close();
      transaction.onabort = () => db.close();
      const store = transaction.objectStore(STORE_NAME);
      const getRequest = store.get(SETS_KEY);

      getRequest.onsuccess = () => {
        resolve(getRequest.result || null);
      };

      getRequest.onerror = () => {
        reject(getRequest.error);
      };
    });

    if (sets && Array.isArray(sets) && sets.length > 0) {
      return sets;
    }
  } catch (err) {
    console.warn("IndexedDB load failed, attempting localStorage migration / fallback:", err);
  }

  // Fallback / Migration from localStorage
  try {
    const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Save to IndexedDB asynchronously for future launches
        savePictureSets(parsed).catch(console.error);
        return parsed;
      }
    }
  } catch (e) {
    console.error("Failed to read legacy picture sets from localStorage:", e);
  }

  // Default sets fallback
  savePictureSets(defaultSets).catch(console.error);
  return defaultSets;
}

/**
 * Persists picture sets to IndexedDB with quota-safe fallback.
 */
export async function savePictureSets(sets: PictureSet[]): Promise<void> {
  try {
    const db = await openPictureDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => db.close();
      transaction.onabort = () => db.close();
      const store = transaction.objectStore(STORE_NAME);
      const putRequest = store.put(sets, SETS_KEY);

      putRequest.onsuccess = () => resolve();
      putRequest.onerror = () => reject(putRequest.error);
    });
  } catch (err) {
    console.warn("Failed to persist picture sets to IndexedDB:", err);
  }

  // Optional safe fallback to localStorage (ignoring quota exceptions)
  try {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(sets));
  } catch (_quotaErr) {
    // QuotaExceededError is expected when storing large image sets in localStorage.
    // Ignored safely because IndexedDB is our primary persistent store.
  }
}
