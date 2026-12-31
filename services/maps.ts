import apiClient from '@/lib/axios'

/**
 * Cartographie Yowyob Location & Maps Platform, par le Core (D-226).
 *
 * Le navigateur n'appelle jamais MAAS : il passe par le Core (`/api/v1/gofp/maps/**`, via la passerelle de ce front),
 * qui appelle MAAS avec le jeton de la personne connectée, met les tuiles en cache et protège le quota partagé.
 */
export const MAPS_BASE = '/api/v1/gofp/maps'

export interface PlaceSuggestion {
  label: string
  ref?: string
  lat?: number
  lon?: number
  category?: string
  address?: string
}

export interface GeocodeMatch {
  address: string
  lat: number
  lon: number
  confidence?: number
}

export interface RouteResult {
  distanceMeters: number
  durationSeconds: number
  /** GeoJSON LineString, paires [longitude, latitude]. */
  geometry: { type: string; coordinates: number[][] }
}

export type TravelMode = 'CAR' | 'MOTORCYCLE' | 'BICYCLE' | 'PEDESTRIAN' | 'TRUCK'

/** Suggestions de lieux pendant la frappe, proches de `near` quand la position est connue. */
export async function autocompletePlaces(prefix: string, near?: { lat: number; lon: number }): Promise<PlaceSuggestion[]> {
  const q = prefix.trim()
  if (q.length < 2) return []
  const { data } = await apiClient.get<PlaceSuggestion[]>(`${MAPS_BASE}/autocomplete`, {
    params: { prefix: q, lat: near?.lat, lon: near?.lon },
  })
  return Array.isArray(data) ? data : []
}

/** Recherche complète (Entrée, repli de la saisie) : mêmes lieux que `autocompletePlaces`, avec filtres facultatifs. */
export async function searchPlaces(query: string, near?: { lat: number; lon: number }, category?: string, radiusMeters?: number): Promise<PlaceSuggestion[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const { data } = await apiClient.get<PlaceSuggestion[]>(`${MAPS_BASE}/search`, {
    params: { query: q, lat: near?.lat, lon: near?.lon, category, radiusMeters },
  })
  return Array.isArray(data) ? data : []
}

/** Lieux autour d'une position (1 km par défaut, 20 km au plus). */
export async function nearbyPlaces(lat: number, lon: number, radiusMeters = 1000): Promise<PlaceSuggestion[]> {
  const { data } = await apiClient.get<PlaceSuggestion[]>(`${MAPS_BASE}/nearby`, { params: { lat, lon, radiusMeters } })
  return Array.isArray(data) ? data : []
}

export async function geocode(query: string): Promise<GeocodeMatch[]> {
  const { data } = await apiClient.get<GeocodeMatch[]>(`${MAPS_BASE}/geocode`, { params: { query: query.trim() } })
  return Array.isArray(data) ? data : []
}

export async function reverseGeocode(lat: number, lon: number): Promise<{ address: string; lat: number; lon: number } | null> {
  const { data } = await apiClient.get(`${MAPS_BASE}/reverse`, { params: { lat, lon }, validateStatus: (s) => s === 200 || s === 204 || s === 404 })
  return data && typeof data === 'object' && 'address' in data ? (data as any) : null
}

/** Itinéraire entre des points (au moins deux) ; le Core choisit le moteur de calcul et renvoie le meilleur trajet. */
export async function routeBetween(points: Array<{ lat: number; lon: number }>, mode: TravelMode = 'CAR'): Promise<RouteResult> {
  const { data } = await apiClient.post<RouteResult>(`${MAPS_BASE}/route`, { waypoints: points, mode })
  return data
}

/** Relais proches d'une position, du plus proche au plus éloigné (distance à vol d'oiseau). */
export interface NearbyRelay {
  relayPoint: { id: string; coreRelayPointId?: string; name: string; street?: string; quarter?: string; city?: string; latitude?: number; longitude?: number; freePlaces?: number; photoUrls?: string[] }
  distanceKm: number
  distanceKind: 'STRAIGHT'
}
export async function nearbyRelays(lat: number, lon: number, radiusKm = 10, limit = 20): Promise<NearbyRelay[]> {
  const { data } = await apiClient.get<NearbyRelay[]>('/api/v1/gofp/relay-point-profiles/nearby', { params: { lat, lon, radiusKm, limit } })
  return Array.isArray(data) ? data : []
}
