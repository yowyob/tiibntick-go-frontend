import apiClient from '@/lib/axios'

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
  }
}

/** Un relais plein ne peut plus recevoir de colis (la capacité inconnue ne bloque pas). */
export const hasRoom = (r: RelayChoice): boolean => r.freePlaces == null || r.freePlaces > 0

export async function listRelayChoices(): Promise<RelayChoice[]> {
  const res = await apiClient.get('/api/v1/gofp/relay-point-profiles/active-approved')
  return (Array.isArray(res.data) ? res.data : []).map(toRelayChoice).filter((r: RelayChoice) => r.id && r.name)
}
