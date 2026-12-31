import apiClient from '@/lib/axios'
import { coreFileUrl } from '@/services/courierVehicleService'
import { nearbyRelays } from '@/services/maps'

/**
 * Points relais ouverts au dépôt (Core gofp) : approuvés, actifs, avec leur capacité libre.
 *   GET /api/v1/gofp/relay-point-profiles/active-approved
 * L'expéditeur en choisit un comme destination ; le livreur y dépose alors le colis (AT_RELAY_HUB).
 */
export interface RelayChoice {
  /** Identifiant de profil, accepté comme `targetRelayPointId` par le Core. */
  id: string
  coreRelayPointId?: string
  name: string
  rating?: number
  address: string
  latitude?: number
  longitude?: number
  parcelCapacity?: number
  freePlaces?: number
  /** Images du point (six au plus, devanture en premier), déjà passées par la passerelle du front (D-403). */
  photoUrls?: string[]
  /** Distance à vol d'oiseau depuis la position donnée (liste « proches » seulement). */
  distanceKm?: number
}

const num = (v: unknown): number | undefined => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))

export function toRelayChoice(d: any): RelayChoice {
  return {
    id: String(d?.id ?? ''),
    coreRelayPointId: d?.coreRelayPointId ? String(d.coreRelayPointId) : undefined,
    name: String(d?.name ?? ''),
    rating: num(d?.rating),
    address: [d?.street, d?.quarter, d?.city].filter((x) => typeof x === 'string' && x.trim()).join(', '),
    latitude: num(d?.latitude),
    longitude: num(d?.longitude),
    parcelCapacity: num(d?.parcelCapacity),
    freePlaces: num(d?.freePlaces),
    photoUrls: Array.isArray(d?.photoUrls) ? d.photoUrls.map(String).filter(Boolean).slice(0, 6).map(coreFileUrl) : [],
  }
}

/** Un relais plein ne peut plus recevoir de colis (la capacité inconnue ne bloque pas). */
export const hasRoom = (r: RelayChoice): boolean => r.freePlaces == null || r.freePlaces > 0

/**
 * Relais ouverts au dépôt, du plus proche au plus éloigné d'une position (D-227) ; sans position, ou si aucun relais
 * n'est dans le rayon, la liste complète comme avant.
 */
export async function listRelayChoicesNear(near?: { latitude?: number; longitude?: number }, radiusKm = 25): Promise<RelayChoice[]> {
  if (near && Number.isFinite(near.latitude) && Number.isFinite(near.longitude)) {
    try {
      const found = await nearbyRelays(near.latitude as number, near.longitude as number, radiusKm, 20)
      const close = found
        .map((n) => ({ ...toRelayChoice(n.relayPoint), distanceKm: n.distanceKm }))
        .filter((r) => r.id && r.name)
      if (close.length > 0) return close
    } catch {
      /* route absente (Core plus ancien) ou refus : la liste complète répond */
    }
  }
  return listRelayChoices()
}

export async function listRelayChoices(): Promise<RelayChoice[]> {
  const res = await apiClient.get('/api/v1/gofp/relay-point-profiles/active-approved')
  return (Array.isArray(res.data) ? res.data : []).map(toRelayChoice).filter((r: RelayChoice) => r.id && r.name)
}
