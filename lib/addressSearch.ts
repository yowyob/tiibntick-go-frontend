/**
 * Address suggestions as the component needs them (flat), whatever shape the Core answers with.
 *
 * `GET /api/addresses/search` returns `AddressDTO[]` = `{ id, address: { street, landmark, quarter, city,
 * region, country, coordinates: { latitude, longitude } }, type }`. A gateway or a content-negotiation quirk can
 * also hand back an envelope (`{data|content: [...]}`), NDJSON text or a single object. The component used to
 * assume a flat array and crashed with `suggestions.map is not a function` on anything else.
 */
import { extractList } from '@/lib/responseList'
export { extractList }

export interface AddressSuggestion {
  id: string
  street: string
  city: string
  district: string
  country: string
  latitude?: number
  longitude?: number
}

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v))
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v)
  return Number.isFinite(n) ? n : undefined
}

export function toSuggestion(raw: unknown): AddressSuggestion | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, any>
  const a = r.address && typeof r.address === 'object' ? r.address : r
  const coords = a.coordinates ?? a.geoCoordinates ?? r.coordinates ?? {}
  const street = str(a.street) || str(a.landmark) || str(a.name)
  const city = str(a.city)
  if (!street && !city) return null
  return {
    id: str(r.id ?? a.id) || `${street}|${city}|${str(a.quarter)}`,
    street,
    city,
    district: str(a.district) || str(a.quarter) || str(a.region),
    country: str(a.country),
    latitude: num(a.latitude ?? coords.latitude ?? coords.lat),
    longitude: num(a.longitude ?? coords.longitude ?? coords.lng ?? coords.lon),
  }
}

export function normalizeAddressSearch(body: unknown): AddressSuggestion[] {
  const seen = new Set<string>()
  const out: AddressSuggestion[] = []
  for (const raw of extractList(body)) {
    const s = toSuggestion(raw)
    if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s) }
  }
  return out
}
