/**
 * Trace GPS gardée pendant une coupure réseau (D-253). Quand le réseau revient, la trace est envoyée au Core comme UNE
 * opération `GPS_UPDATE` de la livraison en cours (journal du propriétaire : pas de changement d'état). La position en
 * direct, elle, reprend normalement : une position vieille de plusieurs minutes ne vaut rien pour le suivi live.
 */
export interface GpsPoint {
  lat: number
  lng: number
  atMs: number
}

/** Au plus un point toutes les 15 s, et pas plus de 120 points (les plus récents). */
export const MIN_GAP_MS = 15_000
export const MAX_POINTS = 120
/** Une trace de plus de 24 h n'a plus d'intérêt. */
export const MAX_AGE_MS = 24 * 3600 * 1000

export function addPoint(trail: GpsPoint[], p: GpsPoint): GpsPoint[] {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return trail
  const last = trail[trail.length - 1]
  if (last && p.atMs - last.atMs < MIN_GAP_MS) return trail
  const next = [...trail, p].filter((x) => p.atMs - x.atMs <= MAX_AGE_MS)
  return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next
}

const ACTIVE = ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'AT_RELAY_HUB']

/** La livraison à laquelle rattacher la trace : la première en cours de route. */
export function activeDeliveryId(deliveries: { delivery: { id: string; status: unknown } }[]): string | null {
  return deliveries.find((d) => ACTIVE.includes(String(d.delivery.status)))?.delivery.id ?? null
}

const key = (userId: string) => `tnt.gpsTrail.${userId}`

export function readTrail(userId: string, storage: Pick<Storage, 'getItem'> = localStorage): GpsPoint[] {
  try {
    const raw = JSON.parse(storage.getItem(key(userId)) ?? '[]')
    return Array.isArray(raw) ? raw.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Number.isFinite(p.atMs)) : []
  } catch {
    return []
  }
}

export function writeTrail(userId: string, trail: GpsPoint[], storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  try {
    if (trail.length) storage.setItem(key(userId), JSON.stringify(trail))
    else storage.removeItem(key(userId))
  } catch {
    /* stockage plein ou refusé : la trace est un confort */
  }
}
