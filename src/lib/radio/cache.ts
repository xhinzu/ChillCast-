/**
 * IndexedDB + localStorage stale-while-revalidate cache for Radio Browser data.
 */

const DB_NAME = 'myujiku_radio_cache_v1';
const STORE_NAME = 'entries';

export const CACHE_TTL = {
  PLACE_STATIONS_MS: 24 * 60 * 60 * 1000, // 24 hours
  SEARCH_MS: 10 * 60 * 1000, // 10 minutes
  DIRECTORY_LISTS_MS: 7 * 24 * 60 * 60 * 1000, // 7 days
};

interface CacheEnvelope<T> {
  key: string;
  data: T;
  storedAt: number;
  ttlMs: number;
}

const memoryFallback = new Map<string, CacheEnvelope<unknown>>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getRadioCacheEntry<T>(key: string): Promise<{
  data: T | null;
  isStale: boolean;
}> {
  const mem = memoryFallback.get(key) as CacheEnvelope<T> | undefined;
  if (mem) {
    return {
      data: mem.data,
      isStale: Date.now() - mem.storedAt > mem.ttlMs,
    };
  }

  const db = await openDb();
  if (!db) return { data: null, isStale: true };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const res = req.result as CacheEnvelope<T> | undefined;
        if (!res) {
          resolve({ data: null, isStale: true });
          return;
        }
        memoryFallback.set(key, res);
        resolve({
          data: res.data,
          isStale: Date.now() - res.storedAt > res.ttlMs,
        });
      };
      req.onerror = () => resolve({ data: null, isStale: true });
    } catch {
      resolve({ data: null, isStale: true });
    }
  });
}

export async function setRadioCacheEntry<T>(
  key: string,
  data: T,
  ttlMs: number
): Promise<void> {
  const envelope: CacheEnvelope<T> = {
    key,
    data,
    storedAt: Date.now(),
    ttlMs,
  };
  memoryFallback.set(key, envelope);

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(envelope);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearRadioCache(): Promise<void> {
  memoryFallback.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getWithStaleWhileRevalidate<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = await getRadioCacheEntry<T>(key);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (cached.data !== null) {
    if (cached.isStale && !isOffline) {
      void fetcher()
        .then((fresh) => setRadioCacheEntry(key, fresh, ttlMs))
        .catch(() => {});
    }
    return cached.data;
  }

  const fresh = await fetcher();
  await setRadioCacheEntry(key, fresh, ttlMs);
  return fresh;
}

