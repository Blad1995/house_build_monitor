const DB_NAME = "house-build-monitor";
const DB_VERSION = 1;
const STORE_NAME = "floor-plans";

export type StoredFloorPlan = {
  floorId: string;
  filename: string;
  uploadedAt: string;
  blob: Blob;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => {
      reject(request.error ?? new Error("Could not open floor plan storage."));
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "floorId" });
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const request = run(store);
        request.onerror = () => {
          reject(request.error ?? new Error("Floor plan storage failed."));
        };
        request.onsuccess = () => {
          resolve(request.result);
        };
        tx.oncomplete = () => {
          db.close();
        };
        tx.onerror = () => {
          reject(tx.error ?? new Error("Floor plan storage failed."));
        };
      }),
  );
}

export async function readStoredFloorPlan(
  floorId: string,
): Promise<StoredFloorPlan | null> {
  if (typeof indexedDB === "undefined") {
    return null;
  }
  const row = await runTransaction("readonly", (store) => store.get(floorId));
  if (row === undefined || row === null) {
    return null;
  }
  const record = row as StoredFloorPlan;
  if (
    typeof record.floorId !== "string" ||
    typeof record.filename !== "string" ||
    !(record.blob instanceof Blob)
  ) {
    return null;
  }
  return record;
}

export async function writeStoredFloorPlan(
  floorId: string,
  file: File,
): Promise<StoredFloorPlan> {
  if (typeof indexedDB === "undefined") {
    throw new Error("This browser cannot store floor plans locally.");
  }
  const record: StoredFloorPlan = {
    floorId,
    filename: file.name,
    uploadedAt: new Date().toISOString(),
    blob: file,
  };
  await runTransaction("readwrite", (store) => store.put(record));
  return record;
}

export async function deleteStoredFloorPlan(floorId: string): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }
  await runTransaction("readwrite", (store) => store.delete(floorId));
}

export async function localPlanPdfAvailable(src: string): Promise<boolean> {
  try {
    const res = await fetch(src, { method: "HEAD", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
