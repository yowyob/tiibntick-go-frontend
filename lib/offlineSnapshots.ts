/**
 * Dernières lectures gardées sur le téléphone (liste des missions du livreur) pour les consulter sans réseau.
 * Isolées par personne, datées, conservées 7 jours (D-253), purgées à la déconnexion. Lecture seule : les actions
 * faites hors ligne passent par la file d'envoi (`offlineQueue.ts`), jamais par ces copies.
 */

/** Au-delà, une copie est trop ancienne pour être montrée comme « dernier état connu ». */
export const MAX_AGE_MS = 7 * 24 * 3600 * 1000

export interface SnapshotRow {
  key: string
  userId: string
  savedAt: number
  data: unknown
}

export interface SnapshotStore {
  get(key: string): Promise<SnapshotRow | undefined>
  put(row: SnapshotRow): Promise<void>
  remove(key: string): Promise<void>
  all(): Promise<SnapshotRow[]>
}

export function createMemorySnapshotStore(): SnapshotStore {
  const rows = new Map<string, SnapshotRow>()
  return {
    get: async (k) => rows.get(k),
    put: async (r) => void rows.set(r.key, r),
    remove: async (k) => void rows.delete(k),
    all: async () => [...rows.values()],
  }
}

const DB = 'tiibntick-snapshots'
const STORE = 'rows'

export const indexedDbSnapshotsAvailable = () => typeof indexedDB !== 'undefined'

export function createIndexedDbSnapshotStore(): SnapshotStore {
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'key' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  const run = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    open().then((db) => new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    }))
  return {
    get: (k) => run('readonly', (s) => s.get(k)) as Promise<SnapshotRow | undefined>,
    put: (r) => run('readwrite', (s) => s.put(r)).then(() => undefined),
    remove: (k) => run('readwrite', (s) => s.delete(k)).then(() => undefined),
    all: () => run('readonly', (s) => s.getAll()) as Promise<SnapshotRow[]>,
  }
}

let shared: SnapshotStore | null = null
function defaultStore(): SnapshotStore {
  shared ??= indexedDbSnapshotsAvailable() ? createIndexedDbSnapshotStore() : createMemorySnapshotStore()
  return shared
}

export const snapshotKey = (userId: string, name: string) => `${userId}::${name}`
export const isFresh = (savedAt: number, now = Date.now()) => now - savedAt <= MAX_AGE_MS

/** Garde la copie ; un échec de stockage ne doit jamais casser l'écran. */
export async function saveSnapshot(userId: string | null | undefined, name: string, data: unknown, store: SnapshotStore = defaultStore(), now = Date.now()): Promise<void> {
  if (!userId) return
  try {
    await store.put({ key: snapshotKey(userId, name), userId, savedAt: now, data })
  } catch {
    /* confort local seulement */
  }
}

export async function loadSnapshot<T>(userId: string | null | undefined, name: string, store: SnapshotStore = defaultStore(), now = Date.now()): Promise<{ data: T; savedAt: number } | null> {
  if (!userId) return null
  try {
    const row = await store.get(snapshotKey(userId, name))
    if (!row) return null
    if (!isFresh(row.savedAt, now)) {
      await store.remove(row.key)
      return null
    }
    return { data: row.data as T, savedAt: row.savedAt }
  } catch {
    return null
  }
}

/** À la déconnexion : toutes les copies de la personne (ou de tout le monde si aucun identifiant). */
export async function purgeSnapshots(userId?: string, store: SnapshotStore = defaultStore()): Promise<void> {
  try {
    for (const row of await store.all()) if (!userId || row.userId === userId) await store.remove(row.key)
  } catch {
    /* idem */
  }
}

/**
 * Lit via le réseau et garde la copie ; si le réseau manque (`isTransport`), rend la dernière copie datée.
 * Toute autre erreur (403, 400…) est relancée : une copie ne doit pas masquer un refus du serveur.
 */
export async function readThrough<T>(
  userId: string | null | undefined,
  name: string,
  fetcher: () => Promise<T>,
  isTransport: (e: unknown) => boolean,
  store: SnapshotStore = defaultStore(),
): Promise<{ data: T; savedAt: number | null }> {
  try {
    const data = await fetcher()
    void saveSnapshot(userId, name, data, store)
    return { data, savedAt: null }
  } catch (e) {
    if (!isTransport(e)) throw e
    const copy = await loadSnapshot<T>(userId, name, store)
    if (!copy) throw e
    return copy
  }
}
