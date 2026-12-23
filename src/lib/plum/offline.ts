export type OfflineDownload = {
  key: string;
  title: string;
  subtitle?: string;
  size: number;
  url: string;
};

type StoredOfflineDownload = OfflineDownload & { blob: Blob };
const DB_NAME = "plumtv-offline";
const STORE_NAME = "videos";
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Offline storage is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage request failed."));
  });
}

export async function listOfflineVideos(): Promise<OfflineDownload[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    const rows = await requestResult(tx.objectStore(STORE_NAME).getAll() as IDBRequest<StoredOfflineDownload[]>);
    return rows.map(({ blob: _blob, ...item }) => item).sort((a, b) => b.key.localeCompare(a.key));
  } finally {
    db.close();
  }
}

export async function getOfflineVideo(key: string): Promise<OfflineDownload | null> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    const row = await requestResult(tx.objectStore(STORE_NAME).get(key) as IDBRequest<StoredOfflineDownload | undefined>);
    if (!row?.blob) return null;
    return { ...row, url: URL.createObjectURL(row.blob) };
  } finally {
    db.close();
  }
}

export async function removeOfflineVideo(key: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(key);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not remove this download."));
      tx.onabort = () => reject(tx.error ?? new Error("Download removal was cancelled."));
    });
  } finally {
    db.close();
  }
}

export async function saveOfflineVideo(item: OfflineDownload, blob: Blob): Promise<void> {
  if (!(blob instanceof Blob) || blob.size === 0) throw new Error("The video file is empty.");
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const stored: StoredOfflineDownload = { ...item, size: blob.size, blob };
    tx.objectStore(STORE_NAME).put(stored);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save this video offline."));
      tx.onabort = () => reject(tx.error ?? new Error("Offline save was cancelled."));
    });
  } finally {
    db.close();
  }
}

export async function downloadOfflineVideo(url: string, title: string, subtitle?: string): Promise<OfflineDownload> {
  const response = await fetch(url, { credentials: "omit", mode: "cors" });
  if (!response.ok) throw new Error(`The video server returned ${response.status}.`);
  const blob = await response.blob();
  if (!blob.size) throw new Error("The video file is empty.");
  const looksLikeVideo = blob.type.startsWith("video/") || /\\.(mp4|m4v|webm|mov)(?:$|[?#])/i.test(url);
  if (!looksLikeVideo) throw new Error("This source is not a downloadable video file. HLS/live streams and web pages cannot be saved in browser offline storage.");
  const item: OfflineDownload = { key: crypto.randomUUID(), title, subtitle, size: blob.size, url };
  await saveOfflineVideo(item, blob);
  return item;
}
