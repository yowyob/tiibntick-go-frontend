import type { Tone } from '@/components/ui/status'
import { errorStatus } from '@/lib/client/errors'
import { errorCodeOf } from '@/lib/parcelCodes'
import type { PlaceDraft } from '@/lib/send/model'
import { toAddressDTO } from '@/lib/send/payload'

/**
 * Changer le LIEU de livraison après l'élection d'un livreur (Core, D-342) : devis dynamique, demande, réponse du livreur,
 * annulation, historique. Logique pure : aucun réseau, aucun DOM. Le montant vient toujours du Core, jamais d'un calcul d'ici.
 */
export const PLACE_STATUSES = ['PENDING', 'ACCEPTED', 'REFUSED', 'EXPIRED', 'CANCELLED'] as const
export type PlaceChangeStatus = (typeof PLACE_STATUSES)[number]

export type PlaceChangePhase = 'BEFORE_PICKUP' | 'AFTER_PICKUP'

/** Nouveau lieu : une adresse (avec ses coordonnées) OU un point relais, jamais les deux. */
export type NewPlace = { type: 'address'; place: PlaceDraft } | { type: 'relay'; relayId: string }

export interface PlaceQuote {
  kind: 'ADDRESS' | 'RELAY_TARGET' | null
  phase: PlaceChangePhase | null
  place: string
  /** Kilomètres en plus ; `null` avant la collecte (le trajet n'est pas calculé). */
  extraKm: number | null
  /** État de la route (1 = libre) ; `null` avant la collecte. */
  roadFactor: number | null
  feeAmount: number
  feeCurrency: string
  /** Phrase du Core qui explique le calcul (dans la langue du Core). */
  breakdown: string
  /** Délai laissé au livreur pour répondre. */
  answerMinutes: number
  supplementRequired: boolean
}

export interface PlaceChange {
  id: string
  needId: string | null
  kind: 'ADDRESS' | 'RELAY_TARGET' | null
  placeLabel: string
  phase: PlaceChangePhase | null
  extraKm: number | null
  roadFactor: number | null
  feeAmount: number
  feeCurrency: string
  breakdown: string
  /** `null` quand le Core envoie un état que ce front ne connaît pas : on le dit sans le deviner. */
  status: PlaceChangeStatus | null
  requestedAt: string | null
  expiresAt: string | null
  decidedAt: string | null
}

/** Réponse à la demande (201) : l'identifiant, l'état, l'échéance et le devis figé. */
export interface PlaceChangeRequested {
  requestId: string
  status: PlaceChangeStatus | null
  expiresAt: string | null
  quote: PlaceQuote
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const iso = (v: unknown): string | null => {
  const s = text(v)
  return s && !Number.isNaN(new Date(s).getTime()) ? s : null
}
const kindOf = (v: unknown): 'ADDRESS' | 'RELAY_TARGET' | null => (v === 'ADDRESS' || v === 'RELAY_TARGET' ? v : null)
const phaseOf = (v: unknown): PlaceChangePhase | null => (v === 'BEFORE_PICKUP' || v === 'AFTER_PICKUP' ? v : null)
const statusOf = (v: unknown): PlaceChangeStatus | null => (typeof v === 'string' && (PLACE_STATUSES as readonly string[]).includes(v) ? (v as PlaceChangeStatus) : null)

export function normalizeQuote(raw: any): PlaceQuote {
  const d = raw?.data && typeof raw.data === 'object' && !('feeAmount' in raw) ? raw.data : raw ?? {}
  return {
    kind: kindOf(d.kind),
    phase: phaseOf(d.phase),
    place: text(d.place) ?? '',
    extraKm: numOrNull(d.extraKm),
    roadFactor: numOrNull(d.roadFactor),
    feeAmount: numOrNull(d.feeAmount) ?? 0,
    feeCurrency: text(d.feeCurrency) ?? 'XAF',
    breakdown: text(d.breakdown) ?? '',
    answerMinutes: numOrNull(d.answerMinutes) ?? 0,
    supplementRequired: d.supplementRequired === true,
  }
}

/** Une ligne du Core. Sans identifiant elle ne peut ni s'annuler ni se répondre : elle est écartée. */
export function normalizePlaceChange(raw: any): PlaceChange | null {
  const id = text(raw?.id)
  if (!id) return null
  return {
    id,
    needId: text(raw?.deliveryNeedId),
    kind: kindOf(raw?.kind),
    placeLabel: text(raw?.placeLabel) ?? '',
    phase: phaseOf(raw?.phase),
    extraKm: numOrNull(raw?.extraKm),
    roadFactor: numOrNull(raw?.roadFactor),
    feeAmount: numOrNull(raw?.feeAmount) ?? 0,
    feeCurrency: text(raw?.feeCurrency) ?? 'XAF',
    breakdown: text(raw?.breakdown) ?? '',
    status: statusOf(raw?.status),
    requestedAt: iso(raw?.requestedAt),
    expiresAt: iso(raw?.expiresAt),
    decidedAt: iso(raw?.decidedAt),
  }
}

export function normalizePlaceChanges(raw: unknown): PlaceChange[] {
  return (Array.isArray(raw) ? raw : []).map(normalizePlaceChange).filter((x): x is PlaceChange => !!x)
}

export function normalizeRequested(raw: any): PlaceChangeRequested {
  const d = raw?.data && typeof raw.data === 'object' && !('requestId' in raw) ? raw.data : raw ?? {}
  return { requestId: text(d.requestId) ?? '', status: statusOf(d.status), expiresAt: iso(d.expiresAt), quote: normalizeQuote(d.quote) }
}

/** Corps de la demande ou du devis : `newDeliveryAddress` (avec coordonnées) OU `newTargetRelayPointId`. */
export function placeBody(target: NewPlace, acceptSupplement?: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = target.type === 'address'
    ? { newDeliveryAddress: toAddressDTO(target.place, 'SECONDARY') }
    : { newTargetRelayPointId: target.relayId }
  if (acceptSupplement !== undefined) body.acceptSupplement = acceptSupplement
  return body
}

/** Une adresse sans coordonnées ne peut pas être chiffrée : le Core la refuse (422), l'écran l'exige avant de demander. */
export const placeHasCoordinates = (p: PlaceDraft): boolean =>
  Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && !(p.latitude === 0 && p.longitude === 0)

/** Ce qui manque au nouveau lieu avant de demander un devis ; `null` quand il est complet. */
export function placeProblem(target: NewPlace | null): 'place_required' | 'street_required' | 'coordinates_required' | null {
  if (!target) return 'place_required'
  if (target.type === 'relay') return target.relayId ? null : 'place_required'
  if (!target.place.city.trim() || !target.place.street.trim()) return 'street_required'
  return placeHasCoordinates(target.place) ? null : 'coordinates_required'
}

// ── États et délais ───────────────────────────────────────────────────────────────────────────────────────────────

const STATUS_TONE: Record<PlaceChangeStatus, Tone> = { PENDING: 'warn', ACCEPTED: 'ok', REFUSED: 'bad', EXPIRED: 'neutral', CANCELLED: 'neutral' }
export const placeStatusTone = (s: PlaceChangeStatus | null): Tone => (s ? STATUS_TONE[s] : 'neutral')
export const placeStatusKey = (s: PlaceChangeStatus | null): string => `placechange.status.${s ? s.toLowerCase() : 'unknown'}`

/** Une demande encore ouverte : le livreur peut répondre, l'expéditeur peut l'annuler. */
export const isPlaceChangeOpen = (c: Pick<PlaceChange, 'status'>): boolean => c.status === 'PENDING'

/** Minutes entières restantes (arrondies vers le haut) ; 0 quand l'échéance est passée ou inconnue. */
export function minutesLeft(expiresAt: string | null, now: number = Date.now()): number {
  if (!expiresAt) return 0
  const ms = new Date(expiresAt).getTime() - now
  return ms > 0 ? Math.ceil(ms / 60_000) : 0
}

/** Une demande « en attente » dont l'échéance est passée : le Core la clôturera ; l'écran ne propose plus d'y répondre. */
export const isPastDeadline = (c: Pick<PlaceChange, 'status' | 'expiresAt'>, now: number = Date.now()): boolean =>
  c.status === 'PENDING' && !!c.expiresAt && new Date(c.expiresAt).getTime() <= now

// ── Erreurs du Core, par code ─────────────────────────────────────────────────────────────────────────────────────

const CODES: Record<string, string> = {
  NO_COURIER_YET: 'placechange.err.no_courier',
  PLACE_REQUIRED: 'placechange.err.place_required',
  PLACE_AMBIGUOUS: 'placechange.err.place_ambiguous',
  PLACE_WITHOUT_COORDINATES: 'placechange.err.no_coordinates',
  ROUTE_UNAVAILABLE: 'placechange.err.route_unavailable',
  SUPPLEMENT_NOT_ACCEPTED: 'placechange.err.supplement_not_accepted',
  DESTINATION_CHANGE_PENDING: 'placechange.err.pending',
  DESTINATION_CHANGE_NOT_FOUND: 'placechange.err.not_found',
  DESTINATION_CHANGE_CLOSED: 'placechange.err.closed',
  PARCEL_CLOSED: 'placechange.err.parcel_closed',
  RELAY_POINT_UNKNOWN: 'placechange.err.relay_unknown',
}

/** Refus qui veulent dire « relisez l'état » : la demande a changé de main ou n'existe plus. */
export const placeErrorNeedsRefresh = (err: unknown): boolean => {
  const c = errorCodeOf(err)
  return c === 'DESTINATION_CHANGE_PENDING' || c === 'DESTINATION_CHANGE_CLOSED' || c === 'DESTINATION_CHANGE_NOT_FOUND'
}

/** Clé de traduction du message à montrer pour un refus du changement de lieu. Toujours une clé : jamais de phrase du serveur. */
export function placeErrorKey(err: unknown): string {
  const byCode = CODES[errorCodeOf(err)]
  if (byCode) return byCode
  const status = errorStatus(err)
  if (status === 0) return 'placechange.err.offline'
  // 503 sans code : le calcul de trajet est indisponible, aucun montant n'est deviné.
  if (status === 503) return 'placechange.err.route_unavailable'
  if (status === 409) return 'placechange.err.conflict'
  if (status === 422) return 'placechange.err.no_coordinates'
  if (status === 403) return 'placechange.err.forbidden'
  if (status === 404) return 'placechange.err.not_found'
  if (status === 429) return 'placechange.err.rate'
  if (status !== undefined && status >= 500) return 'placechange.err.server'
  return 'placechange.err.generic'
}

// ── Journal des changements de destinataire ───────────────────────────────────────────────────────────────────────

export interface RecipientChangeLine {
  id: string
  at: string | null
  phase: PlaceChangePhase | null
  /** `CONTACT` (personne, contacts ou mode), `ADDRESS` ou `RELAY_TARGET` (lieu, écrit à l'acceptation du livreur). */
  kind: 'CONTACT' | 'ADDRESS' | 'RELAY_TARGET' | null
  feeAmount: number
  feeCurrency: string
  feeStatus: 'NONE' | 'DUE' | string
  before: string | null
  after: string | null
}

export function normalizeRecipientChanges(raw: unknown): RecipientChangeLine[] {
  const rows = Array.isArray(raw) ? raw : []
  return rows
    .map((r: any): RecipientChangeLine | null => {
      const id = text(r?.id)
      if (!id) return null
      const kind = r?.kind === 'CONTACT' || r?.kind === 'ADDRESS' || r?.kind === 'RELAY_TARGET' ? r.kind : null
      return {
        id,
        at: iso(r?.changedAt),
        phase: phaseOf(r?.phase),
        kind,
        feeAmount: numOrNull(r?.feeAmount) ?? 0,
        feeCurrency: text(r?.feeCurrency) ?? 'XAF',
        feeStatus: text(r?.feeStatus) ?? 'NONE',
        before: text(r?.beforeSnapshot),
        after: text(r?.afterSnapshot),
      }
    })
    .filter((x): x is RecipientChangeLine => !!x)
}

/** Lit « mode=ACCOUNT; account=…; name=Awa M; email=… » : seuls le mode et le nom sont montrés (le reste est masqué ou privé). */
export function readSnapshot(s: string | null): { mode: string | null; name: string | null } {
  if (!s) return { mode: null, name: null }
  const part = (key: string) => {
    const m = new RegExp(`(?:^|; )${key}=([^;]*)`).exec(s)
    const v = m?.[1]?.trim()
    return v && v !== 'null' ? v : null
  }
  return { mode: part('mode'), name: part('name') }
}
