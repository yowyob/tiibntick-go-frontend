/**
 * Pont entre la boîte de notifications et les écrans : le Core écrit une notification à chaque événement Kafka qui
 * concerne l'utilisateur (changement d'état de livraison, retard, paiement…). Quand la cloche en découvre une
 * nouvelle, les listes affichées se rechargent au lieu d'attendre une action de l'utilisateur.
 */
export const INBOX_NEW_EVENT = 'tnt:inbox-new'

export interface InboxNewDetail { ids: string[]; linkKinds: string[] }

export function announceNewNotifications(items: Array<{ id: string; linkKind?: string }>): void {
  if (typeof window === 'undefined' || items.length === 0) return
  window.dispatchEvent(new CustomEvent<InboxNewDetail>(INBOX_NEW_EVENT, {
    detail: { ids: items.map((i) => i.id), linkKinds: items.map((i) => i.linkKind ?? '') },
  }))
}

/** Écoute les nouvelles notifications ; retourne la fonction d'arrêt. */
export function onNewNotifications(cb: (detail: InboxNewDetail) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => cb((e as CustomEvent<InboxNewDetail>).detail)
  window.addEventListener(INBOX_NEW_EVENT, handler)
  return () => window.removeEventListener(INBOX_NEW_EVENT, handler)
}

/** Ids déjà vus : `fresh` rend ceux qui ne l'étaient pas, la toute première lecture ne compte pas comme nouvelle. */
export function createSeenTracker() {
  const seen = new Set<string>()
  let primed = false
  return {
    fresh<T extends { id: string; read?: boolean }>(items: T[]): T[] {
      const out = primed ? items.filter((i) => !seen.has(i.id) && !i.read) : []
      items.forEach((i) => seen.add(i.id))
      primed = true
      return out
    },
  }
}
