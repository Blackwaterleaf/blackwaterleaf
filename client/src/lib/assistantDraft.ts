/**
 * Keeps the local identification draft (chosen images + note) across the
 * sign-in redirect in IndexedDB on this device only. Images never leave the
 * browser until the user starts an analysis. Drafts expire after 30 minutes
 * and are cleared as soon as they are restored.
 */
export type AssistantDraft = {
  files: File[];
  note: string;
  selected: number;
  savedAt: number;
};

const DB_NAME = "bwl-assistant";
const STORE = "drafts";
const KEY = "identify";
const MAX_AGE_MS = 30 * 60 * 1000;
const MAX_BYTES = 8 * 1024 * 1024;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexeddb_unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexeddb_open_failed"));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("indexeddb_request_failed"));
    });
  } finally {
    db.close();
  }
}

export async function saveAssistantDraft(draft: Omit<AssistantDraft, "savedAt">) {
  const total = draft.files.reduce((sum, file) => sum + file.size, 0);
  if (!draft.files.length || total > MAX_BYTES) return false;
  try {
    await withStore("readwrite", store => store.put({ ...draft, savedAt: Date.now() }, KEY));
    return true;
  } catch {
    return false;
  }
}

export async function loadAssistantDraft(): Promise<AssistantDraft | null> {
  try {
    const draft = await withStore<AssistantDraft | undefined>("readonly", store => store.get(KEY) as IDBRequest<AssistantDraft | undefined>);
    if (!draft || !Array.isArray(draft.files) || !draft.files.length) return null;
    if (Date.now() - draft.savedAt > MAX_AGE_MS) {
      await clearAssistantDraft();
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export async function clearAssistantDraft() {
  try {
    await withStore("readwrite", store => store.delete(KEY));
  } catch {
    // Ignore – drafts are a convenience, never required.
  }
}
