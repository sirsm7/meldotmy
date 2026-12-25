import { envReady } from "./config.js";

export const DB_NAME = "meldotmy_portal_cache";
export const DB_VERSION = 1;
export const STORES = Object.freeze(["meldotmy_sekolah", "meldotmy_stats"]);

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const memoryCache = Object.create(null);
const inFlightRevalidations = new Map();

let dbPromise = null;
let idbAvailable = typeof window !== "undefined" &&
  typeof window.indexedDB !== "undefined" &&
  window.indexedDB !== null;

function getMemoryStore(storeName) {
  if (!memoryCache[storeName]) {
    memoryCache[storeName] = Object.create(null);
  }
  return memoryCache[storeName];
}

function clearInFlightForStore(storeName) {
  const prefix = storeName + "::";
  for (const key of inFlightRevalidations.keys()) {
    if (key.startsWith(prefix)) {
      inFlightRevalidations.delete(key);
    }
  }
}

function openDatabase() {
  if (!idbAvailable) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    let request;
    try {
      request = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch (_) {
      idbAvailable = false;
      dbPromise = null;
      resolve(null);
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const tx = event.target.transaction;
      const existingNames = Array.from(db.objectStoreNames);

      for (let i = 0; i < existingNames.length; i += 1) {
        const existingName = existingNames[i];
        if (!STORES.includes(existingName)) {
          db.deleteObjectStore(existingName);
        } else if (event.oldVersion > 0 && tx) {
          tx.objectStore(existingName).clear();
        }
      }

      for (let i = 0; i < STORES.length; i += 1) {
        const storeName = STORES[i];
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: "key" });
        }
      }
    };

    request.onsuccess = (event) => {
      const db = event.target.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      idbAvailable = false;
      dbPromise = null;
      resolve(null);
    };

    request.onblocked = () => {
      idbAvailable = false;
      dbPromise = null;
      resolve(null);
    };
  });

  return dbPromise;
}

export async function get(storeName, key) {
  const normalizedKey = String(key);
  const memStore = getMemoryStore(storeName);
  const db = await openDatabase();

  if (!db) {
    return memStore[normalizedKey] || null;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.get(normalizedKey);

      req.onsuccess = () => {
        const record = req.result || null;
        if (record) {
          memStore[normalizedKey] = record;
        }
        resolve(record || memStore[normalizedKey] || null);
      };

      req.onerror = () => {
        resolve(memStore[normalizedKey] || null);
      };

      tx.onabort = () => {
        resolve(memStore[normalizedKey] || null);
      };
    } catch (_) {
      resolve(memStore[normalizedKey] || null);
    }
  });
}

export async function set(storeName, key, data, ttlMs = DEFAULT_TTL_MS) {
  const now = Date.now();
  const effectiveTtl = typeof ttlMs === "number" && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS;
  const record = {
    key: String(key),
    data,
    cachedAt: now,
    expiresAt: now + effectiveTtl
  };

  const memStore = getMemoryStore(storeName);
  memStore[record.key] = record;

  const db = await openDatabase();
  if (!db) {
    return record;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.put(record);

      tx.oncomplete = () => {
        resolve(record);
      };

      tx.onerror = () => {
        resolve(record);
      };

      tx.onabort = () => {
        resolve(record);
      };
    } catch (_) {
      resolve(record);
    }
  });
}

export async function invalidateKey(storeName, key) {
  const normalizedKey = String(key);
  const memStore = getMemoryStore(storeName);
  delete memStore[normalizedKey];
  inFlightRevalidations.delete(storeName + "::" + normalizedKey);

  const db = await openDatabase();
  if (!db) {
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.delete(normalizedKey);

      tx.oncomplete = () => {
        resolve();
      };

      tx.onerror = () => {
        resolve();
      };

      tx.onabort = () => {
        resolve();
      };
    } catch (_) {
      resolve();
    }
  });
}

export async function invalidateStore(storeName) {
  memoryCache[storeName] = Object.create(null);
  clearInFlightForStore(storeName);

  const db = await openDatabase();
  if (!db) {
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.clear();

      tx.oncomplete = () => {
        resolve();
      };

      tx.onerror = () => {
        resolve();
      };

      tx.onabort = () => {
        resolve();
      };
    } catch (_) {
      resolve();
    }
  });
}

async function revalidateEntry(storeName, key, fetcherFn, ttlMs, onUpdate) {
  const normalizedKey = String(key);
  const inflightKey = storeName + "::" + normalizedKey;
  if (inFlightRevalidations.has(inflightKey)) {
    return inFlightRevalidations.get(inflightKey);
  }

  const task = (async () => {
    try {
      await envReady;
      const freshData = await fetcherFn();
      if (inFlightRevalidations.get(inflightKey) !== task) {
        return freshData;
      }
      await set(storeName, normalizedKey, freshData, ttlMs);
      if (typeof onUpdate === "function") {
        try {
          onUpdate(freshData);
        } catch (_) {}
      }
      return freshData;
    } finally {
      if (inFlightRevalidations.get(inflightKey) === task) {
        inFlightRevalidations.delete(inflightKey);
      }
    }
  })();

  inFlightRevalidations.set(inflightKey, task);
  return task;
}

export async function getWithSWR(storeName, key, fetcherFn, options = {}) {
  if (!STORES.includes(storeName)) {
    throw new Error("Stor cache tidak berdaftar: " + storeName);
  }

  const opts = options && typeof options === "object" ? options : {};
  const ttlMs = typeof opts.ttlMs === "number" ? opts.ttlMs : DEFAULT_TTL_MS;
  const forceRefresh = Boolean(opts.forceRefresh);
  const onUpdate = typeof opts.onUpdate === "function" ? opts.onUpdate : null;
  const normalizedKey = String(key);

  if (forceRefresh) {
    const fresh = await revalidateEntry(storeName, normalizedKey, fetcherFn, ttlMs, null);
    return {
      data: fresh,
      source: "network",
      stale: false
    };
  }

  const existing = await get(storeName, normalizedKey);
  const now = Date.now();

  if (existing && typeof existing.data !== "undefined") {
    const isExpired = now >= existing.expiresAt;
    if (isExpired && typeof fetcherFn === "function") {
      revalidateEntry(storeName, normalizedKey, fetcherFn, ttlMs, onUpdate).catch(() => {});
    }
    return {
      data: existing.data,
      source: idbAvailable ? "indexeddb" : "memory",
      stale: isExpired
    };
  }

  if (typeof fetcherFn !== "function") {
    return {
      data: null,
      source: "none",
      stale: false
    };
  }

  const initialData = await revalidateEntry(storeName, normalizedKey, fetcherFn, ttlMs, null);
  return {
    data: initialData,
    source: "network",
    stale: false
  };
}

export async function clearAll() {
  inFlightRevalidations.clear();
  for (let i = 0; i < STORES.length; i += 1) {
    await invalidateStore(STORES[i]);
  }
}

export function isIndexedDBAvailable() {
  return idbAvailable;
}