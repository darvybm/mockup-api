/**
 * The records of each snapshot, kept apart from the rest of the mock data in IndexedDB: a project
 * with thousands of records does not fit several times in localStorage. Memory keeps a copy for
 * the visit, and is all there is where IndexedDB is missing (tests) or fails.
 */

export interface SnapshotResourceData {
  name: string;
  basePath: string;
  idField: string;
  records: Record<string, unknown>[];
}

const DB_NAME = "mockupapi-snapshots";
const STORE = "snapshots";
const memory = new Map<string, SnapshotResourceData[]>();
// Snapshots used to live in localStorage, where they filled the room the mock data needs.
try {
  for (const key of Object.keys(globalThis.localStorage ?? {})) {
    if (key.startsWith("mockupapi:snapshot:")) globalThis.localStorage.removeItem(key);
  }
} catch {
  // Storage blocked: nothing to clean.
}
let opening: Promise<IDBDatabase | null> | undefined;

function database(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    if (!globalThis.indexedDB) {
      resolve(null);
      return;
    }
    const request = globalThis.indexedDB.open(DB_NAME, 1);
    request.addEventListener("upgradeneeded", () => request.result.createObjectStore(STORE));
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => resolve(null));
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  const db = await database();
  if (!db) return undefined;
  return new Promise((resolve) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE));
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => resolve(undefined));
  });
}

export const snapshotStore = {
  /** Keeps the data at once in memory; writing it to disk finishes on its own. */
  save(id: string, data: SnapshotResourceData[]): void {
    memory.set(id, data);
    void run("readwrite", (store) => store.put(data, id));
  },

  async load(id: string): Promise<SnapshotResourceData[] | undefined> {
    const kept = memory.get(id);
    if (kept) return kept;
    // Written by save() above from the same shape.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const data = (await run("readonly", (store) => store.get(id))) as
      SnapshotResourceData[] | undefined;
    if (data) memory.set(id, data);
    return data;
  },

  remove(id: string): void {
    memory.delete(id);
    void run("readwrite", (store) => store.delete(id));
  },
};
