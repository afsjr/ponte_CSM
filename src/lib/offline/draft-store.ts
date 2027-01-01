const DB_NAME = 'ponte_csm_drafts';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';

export const DEFAULT_DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

export type DraftRecord<T = unknown> = {
  key: string;
  userId: string;
  scope: string;
  updatedAt: number;
  expiresAt: number;
  payload: T;
};

const memoryFallback = new Map<string, DraftRecord>();

export function buildDraftKey(userId: string, scope: string): string {
  return `${userId.trim()}::${scope.trim()}`;
}

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('expiresAt', 'expiresAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
  });
}

async function withStore<R>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<R>
): Promise<R> {
  const db = await openDraftDb();
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    });
  } finally {
    db.close();
  }
}

export async function saveDraft<T>(
  userId: string,
  scope: string,
  payload: T,
  ttlMs: number = DEFAULT_DRAFT_TTL_MS,
  nowMs: number = Date.now()
): Promise<DraftRecord<T> | null> {
  const safeUserId = userId.trim();
  const safeScope = scope.trim();
  if (!safeUserId || !safeScope) return null;

  const record: DraftRecord<T> = {
    key: buildDraftKey(safeUserId, safeScope),
    userId: safeUserId,
    scope: safeScope,
    updatedAt: nowMs,
    expiresAt: nowMs + Math.max(1000, ttlMs),
    payload,
  };

  if (hasIndexedDb()) {
    try {
      await withStore('readwrite', (store) => store.put(record));
      return record;
    } catch {
      // Fallback silencioso para memória se IndexedDB estiver bloqueado (ex.: aba privada restrita)
    }
  }

  memoryFallback.set(record.key, record);
  return record;
}

export async function loadDraft<T>(
  userId: string,
  scope: string,
  nowMs: number = Date.now()
): Promise<DraftRecord<T> | null> {
  const safeUserId = userId.trim();
  const safeScope = scope.trim();
  if (!safeUserId || !safeScope) return null;

  const key = buildDraftKey(safeUserId, safeScope);
  let record: DraftRecord<T> | undefined;

  if (hasIndexedDb()) {
    try {
      record = (await withStore('readonly', (store) => store.get(key))) as DraftRecord<T> | undefined;
    } catch {
      record = memoryFallback.get(key) as DraftRecord<T> | undefined;
    }
  } else {
    record = memoryFallback.get(key) as DraftRecord<T> | undefined;
  }

  if (!record) return null;

  // Isolamento estrito por usuário + expiração por TTL
  if (record.userId !== safeUserId || record.expiresAt <= nowMs) {
    await deleteDraft(safeUserId, safeScope);
    return null;
  }

  return record;
}

export async function deleteDraft(userId: string, scope: string): Promise<void> {
  const safeUserId = userId.trim();
  const safeScope = scope.trim();
  if (!safeUserId || !safeScope) return;

  const key = buildDraftKey(safeUserId, safeScope);
  memoryFallback.delete(key);

  if (hasIndexedDb()) {
    try {
      await withStore('readwrite', (store) => store.delete(key));
    } catch {
      // Ignora falha silenciosa
    }
  }
}

export async function purgeExpiredDrafts(nowMs: number = Date.now()): Promise<number> {
  let removed = 0;

  for (const [key, record] of memoryFallback.entries()) {
    if (record.expiresAt <= nowMs) {
      memoryFallback.delete(key);
      removed += 1;
    }
  }

  if (hasIndexedDb()) {
    try {
      const db = await openDraftDb();
      try {
        removed += await new Promise<number>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const idx = store.index('expiresAt');
          const range = IDBKeyRange.upperBound(nowMs);
          let count = 0;
          const cursorReq = idx.openCursor(range);
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              cursor.delete();
              count += 1;
              cursor.continue();
            } else {
              resolve(count);
            }
          };
          cursorReq.onerror = () => reject(cursorReq.error ?? new Error('Cursor failed'));
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignora falha silenciosa
    }
  }

  return removed;
}
