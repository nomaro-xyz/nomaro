"use client";

/*
 * Where the venue API key lives: IndexedDB of this browser profile, database "nomaro-venue", store "keys", one record per
 * wallet address. Nothing here is ever sent to Nomaro's server. Anyone who can use this browser profile can trade with
 * the key until it is forgotten here and replaced or revoked on the venue.
 */

export type StoredKey = {
  address: string;
  accountIndex: number;
  keyIndex: number;
  publicKey: string;
  privateKey: string;
  createdAt: number;
};

const DB = "nomaro-venue";
const STORE = "keys";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("This browser has no IndexedDB, so a trading key cannot be kept."));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "address" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB could not be opened."));
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const keystore = {
  get: (address: string) => tx<StoredKey | undefined>("readonly", (s) => s.get(address.toLowerCase()) as IDBRequest<StoredKey | undefined>).catch(() => undefined),
  put: (k: StoredKey) => tx("readwrite", (s) => s.put({ ...k, address: k.address.toLowerCase() })),
  forget: (address: string) => tx("readwrite", (s) => s.delete(address.toLowerCase())),
};
