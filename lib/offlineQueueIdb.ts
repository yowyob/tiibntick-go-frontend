import type { QueueStore, QueuedOp } from '@/lib/offlineQueue'

/** File hors-ligne persistante (IndexedDB) : survit à la fermeture de l'onglet et aux coupures réseau. */
const DB_PREFIX = 'tiibntick-offline'
const OPS = 'ops'
const BLOBS = 'blobs'

function open(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(`${DB_PREFIX}-${userId}`, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(OPS)) db.createObjectStore(OPS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(BLOBS)) db.createObjectStore(BLOBS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function run<T>(userId: string, store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open(userId).then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        tx.oncomplete = () => {
          db.close()
          resolve(req ? (req.result as T) : undefined)
        }
        tx.onerror = tx.onabort = () => {
          db.close()
          reject(tx.error)
        }
      }),
  )
}

/** Une base par utilisateur : la file d'un compte n'est jamais envoyée avec le jeton d'un autre. */
export function createIndexedDbStore(userId: string): QueueStore {
  return {
    all: async () => ((await run<QueuedOp[]>(userId, OPS, 'readonly', (s) => s.getAll())) ?? []) as QueuedOp[],
    put: async (op) => void (await run(userId, OPS, 'readwrite', (s) => s.put(op))),
    remove: async (ids) => void (await run(userId, OPS, 'readwrite', (s) => void ids.forEach((id) => s.delete(id)))),
    putBlob: async (id, blob) => void (await run(userId, BLOBS, 'readwrite', (s) => s.put(blob, id))),
    getBlob: async (id) => (await run<Blob | undefined>(userId, BLOBS, 'readonly', (s) => s.get(id))) ?? undefined,
    removeBlob: async (id) => void (await run(userId, BLOBS, 'readwrite', (s) => s.delete(id))),
  }
}

export const indexedDbAvailable = () => typeof indexedDB !== 'undefined'
