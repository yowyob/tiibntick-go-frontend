import type { Tone } from '@/components/ui/status'

/**
 * Colis à recevoir : les colis dont la personne connectée est la DESTINATAIRE (Core, `GET /api/v1/parcel-codes/incoming`).
 * Logique pure : aucun réseau, aucun DOM. La liste ne porte JAMAIS le code de livraison, seulement son état ; il se lit
 * dans la messagerie du colis.
 */

/** Étapes d'un colis vues par le destinataire. */
export const INCOMING_STATES = ['PREPARING', 'ON_THE_WAY', 'AT_RELAY', 'DELIVERED', 'ON_HOLD', 'FAILED', 'CANCELLED'] as const
export type IncomingState = (typeof INCOMING_STATES)[number]

/** Code de livraison : à attendre (il arrivera dans la messagerie), utilisé (colis remis), sans objet (échec ou annulation). */
export const DELIVERY_CODE_STATES = ['TO_EXPECT', 'USED', 'NOT_NEEDED'] as const
export type DeliveryCodeState = (typeof DELIVERY_CODE_STATES)[number]

export interface IncomingArrival {
  type: 'RELAY_POINT' | 'ADDRESS'
  /** Libellé lisible fourni par le Core (« Chez Awa », « Carrefour X, Bastos, Yaoundé »). Vide si inconnu. */
  label: string
}

export interface IncomingParcel {
  /** Identifiant de la LIVRAISON : c'est aussi celui de la conversation du colis. */
  deliveryId: string
  needId: string | null
  /** `null` quand le Core envoie une étape que ce front ne connaît pas encore : on la dit sans la deviner. */
  state: IncomingState | null
  title: string
  trackingCode: string | null
  arrival: IncomingArrival | null
  /** ISO 8601 valide, ou `null` quand aucune remise n'est convenue. */
  expectedAt: string | null
  ownerName: string | null
  deliveryCode: DeliveryCodeState | null
}

export interface IncomingPage {
  items: IncomingParcel[]
  page: number
  size: number
  hasMore: boolean
}

export const INCOMING_PAGE_SIZE = 20

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

function oneOf<T extends string>(list: readonly T[], v: unknown): T | null {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null
}

/** Une ligne du Core. Sans identifiant de livraison elle ne peut ni s'ouvrir ni se garder : elle est écartée. */
export function normalizeIncomingParcel(raw: any): IncomingParcel | null {
  const deliveryId = text(raw?.deliveryId)
  if (!deliveryId) return null
  const arrivalType = oneOf(['RELAY_POINT', 'ADDRESS'] as const, raw?.arrival?.type)
  const expected = text(raw?.expectedAt)
  return {
    deliveryId,
    needId: text(raw?.needId),
    state: oneOf(INCOMING_STATES, raw?.state),
    title: text(raw?.title) ?? '',
    trackingCode: text(raw?.trackingCode),
    arrival: arrivalType ? { type: arrivalType, label: text(raw?.arrival?.label) ?? '' } : null,
    expectedAt: expected && !Number.isNaN(new Date(expected).getTime()) ? expected : null,
    ownerName: text(raw?.ownerName),
    // Le Core n'envoie jamais le code lui-même ; si un jour il le faisait, il ne prendrait pas la place d'un état.
    deliveryCode: oneOf(DELIVERY_CODE_STATES, raw?.deliveryCode),
  }
}

export function normalizeIncomingPage(raw: any, asked: { page: number; size: number }): IncomingPage {
  const d = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) && 'items' in raw.data ? raw.data : raw ?? {}
  const items = (Array.isArray(d.items) ? d.items : []).map(normalizeIncomingParcel).filter((x: IncomingParcel | null): x is IncomingParcel => !!x)
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  return { items, page: num(d.page, asked.page), size: num(d.size, asked.size), hasMore: d.hasMore === true }
}

/**
 * Ajoute la page suivante à ce qui est déjà affiché. Un colis nouveau peut décaler les pages : un même colis ne
 * s'affiche jamais deux fois (la ligne la plus récente remplace l'ancienne, à sa place).
 */
export function mergeIncoming(current: IncomingParcel[], next: IncomingParcel[]): IncomingParcel[] {
  const fresh = new Map(next.map((p) => [p.deliveryId, p]))
  const seen = new Set<string>()
  const out: IncomingParcel[] = []
  for (const p of current) {
    seen.add(p.deliveryId)
    out.push(fresh.get(p.deliveryId) ?? p)
  }
  for (const p of next) if (!seen.has(p.deliveryId)) { seen.add(p.deliveryId); out.push(p) }
  return out
}

const STATE_TONE: Record<IncomingState, Tone> = {
  PREPARING: 'neutral', ON_THE_WAY: 'warn', AT_RELAY: 'info', DELIVERED: 'ok', ON_HOLD: 'warn', FAILED: 'bad', CANCELLED: 'bad',
}
export const incomingTone = (s: IncomingState | null): Tone => (s ? STATE_TONE[s] : 'neutral')

export const incomingStateKey = (s: IncomingState | null): string => `incoming.state.${s ? s.toLowerCase() : 'unknown'}`

export const deliveryCodeKey = (c: DeliveryCodeState): string => `incoming.code.${c.toLowerCase()}`

/** Une remise terminée ou abandonnée : plus rien à attendre, la carte passe au second plan. */
export const isIncomingClosed = (p: Pick<IncomingParcel, 'state'>): boolean =>
  p.state === 'DELIVERED' || p.state === 'FAILED' || p.state === 'CANCELLED'

/** Titre affichable : un colis sans titre reste identifiable par son code de suivi, jamais par un texte inventé. */
export const incomingTitle = (p: Pick<IncomingParcel, 'title' | 'trackingCode'>, fallback: string): string => p.title || p.trackingCode || fallback
