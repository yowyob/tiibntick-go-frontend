'use client'

import { useEffect, useState } from 'react'
import { geocode } from '@/services/maps'

/**
 * Une annonce enregistrée sans coordonnées (adresse tapée à la main, sans choisir une suggestion) n'avait pas de carte.
 * On retrouve alors la position d'après le texte de l'adresse, par le géocodage du Core, pour montrer au moins les repères.
 */
export interface LatLon { lat: number; lon: number }

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** Coordonnées déjà portées par l'adresse, sinon null. (0 n'est pas une position valide ici : l'océan.) */
export function coordsOf(addr: any): LatLon | null {
  return addr && finite(addr.latitude) && finite(addr.longitude) && (addr.latitude !== 0 || addr.longitude !== 0)
    ? { lat: addr.latitude, lon: addr.longitude }
    : null
}

/** Le texte à géocoder : rue ou repère, quartier, ville, pays ; rien si l'adresse ne dit même pas la ville. */
export function addressQuery(addr: any): string {
  if (!addr || !String(addr.city ?? '').trim()) return ''
  return [addr.street || addr.description, addr.district, addr.city, addr.country]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(', ')
}

const cache = new Map<string, LatLon | null>()

async function resolve(query: string): Promise<LatLon | null> {
  if (!query) return null
  if (cache.has(query)) return cache.get(query) ?? null
  try {
    const best = (await geocode(query)).find((m) => finite(m.lat) && finite(m.lon))
    const found = best ? { lat: best.lat, lon: best.lon } : null
    cache.set(query, found)
    return found
  } catch {
    return null // pas mis en cache : un nouvel essai est possible à la prochaine ouverture
  }
}

export interface AnnouncementPoints {
  pickup: LatLon | null
  delivery: LatLon | null
  /** Vrai quand au moins une position vient du texte de l'adresse et non des coordonnées enregistrées. */
  approximate: boolean
  resolving: boolean
}

export function useAnnouncementPoints(a: any | null, enabled = true): AnnouncementPoints {
  const own = { pickup: coordsOf(a?.pickupAddress), delivery: coordsOf(a?.deliveryAddress) }
  const pq = own.pickup ? '' : addressQuery(a?.pickupAddress)
  const dq = own.delivery ? '' : addressQuery(a?.deliveryAddress)
  const [found, setFound] = useState<{ key: string; pickup: LatLon | null; delivery: LatLon | null }>({ key: '', pickup: null, delivery: null })
  const key = `${a?.id ?? ''}|${pq}|${dq}`
  const need = enabled && (pq !== '' || dq !== '')

  useEffect(() => {
    if (!need) return
    let live = true
    void Promise.all([resolve(pq), resolve(dq)]).then(([pickup, delivery]) => { if (live) setFound({ key, pickup, delivery }) })
    return () => { live = false }
  }, [need, key, pq, dq])

  const ready = found.key === key
  const pickup = own.pickup ?? (ready ? found.pickup : null)
  const delivery = own.delivery ?? (ready ? found.delivery : null)
  return {
    pickup,
    delivery,
    approximate: (!own.pickup && !!pickup) || (!own.delivery && !!delivery),
    resolving: need && !ready,
  }
}
