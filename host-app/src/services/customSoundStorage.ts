import { SoundEffectType, StorageKey } from "../types/enums";

const DB_NAME = StorageKey.SoundDbName;
const DB_VERSION = 1;
const STORE_NAME = "custom_sound_store";

function openSoundDatabase(): Promise<IDBDatabase> {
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

export async function loadCustomSoundFiles(): Promise<Partial<Record<SoundEffectType, string>>> {
  try {
    const db = await openSoundDatabase();
    return await new Promise<Partial<Record<SoundEffectType, string>>>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => db.close();
      transaction.onabort = () => db.close();
      const store = transaction.objectStore(STORE_NAME);
      const results: Partial<Record<SoundEffectType, string>> = {};
      const request = store.openCursor();

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          results[cursor.key as SoundEffectType] = cursor.value;
          cursor.continue();
        } else {
          resolve(results);
        }
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (err) {
    console.warn("IndexedDB sound load failed, checking localStorage fallback:", err);
    try {
      const saved = localStorage.getItem(StorageKey.CustomSoundFiles);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error("Failed to load custom sounds from localStorage:", e);
    }
    return {};
  }
}

export async function saveCustomSoundFile(type: SoundEffectType, dataUri: string): Promise<void> {
  try {
    const db = await openSoundDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => db.close();
      transaction.onabort = () => db.close();
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(dataUri, type);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn("IndexedDB sound put failed:", err);
  }

  // Backup to localStorage if reasonably small
  try {
    const existingStr = localStorage.getItem(StorageKey.CustomSoundFiles);
    const existing = existingStr ? JSON.parse(existingStr) : {};
    existing[type] = dataUri;
    localStorage.setItem(StorageKey.CustomSoundFiles, JSON.stringify(existing));
  } catch (_e) {
    // Quota limits in localStorage ignored gracefully
  }
}

export async function deleteCustomSoundFile(type: SoundEffectType): Promise<void> {
  try {
    const db = await openSoundDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => db.close();
      transaction.onabort = () => db.close();
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(type);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn("IndexedDB sound delete failed:", err);
  }

  try {
    const existingStr = localStorage.getItem(StorageKey.CustomSoundFiles);
    if (existingStr) {
      const existing = JSON.parse(existingStr);
      delete existing[type];
      localStorage.setItem(StorageKey.CustomSoundFiles, JSON.stringify(existing));
    }
  } catch (_e) { }
}
