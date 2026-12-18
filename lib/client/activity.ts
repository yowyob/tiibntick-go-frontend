/**
 * Registre des requêtes en cours. Il alimente l'animation d'attente longue : toute requête de l'application passée
 * par le client d'API (`lib/axios.ts`) est signalée quand elle dépasse quelques secondes, sans que chaque écran
 * ait à s'en occuper.
 */

export type Pending = { id: number; startedAt: number; write: boolean }

let pending: Pending[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const snapshot = () => pending

/** Enregistre une requête qui démarre ; renvoie l'identifiant à passer à `end`. */
export function begin(write = false): number {
  const id = ++seq
  pending = [...pending, { id, startedAt: Date.now(), write }]
  emit()
  return id
}

export function end(id: number | undefined): void {
  if (id === undefined) return
  const next = pending.filter((p) => p.id !== id)
  if (next.length === pending.length) return
  pending = next
  emit()
}

/** Suit une promesse quelconque (appel direct hors client d'API). */
export async function track<T>(work: () => Promise<T>, write = false): Promise<T> {
  const id = begin(write)
  try {
    return await work()
  } finally {
    end(id)
  }
}
