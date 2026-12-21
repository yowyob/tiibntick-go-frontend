import { translate } from '@/lib/i18n/global'
import { routeBetween, type TravelMode } from '@/services/maps'

/**
 * Itinéraire entre deux points, calculé par le Core avec Yowyob Location & Maps (D-226) : plus de serveur OSRM public.
 *
 * La réponse garde la forme que les écrans lisaient déjà (`routes[0].distance` en mètres, `.duration` en secondes,
 * `.geometry` GeoJSON), pour que la carte et les fiches n'aient rien à changer.
 *   profile : 'driving' | 'car' (défaut), 'bike' | 'cycling', 'moto', 'foot' | 'walking'
 */
const MODES: Record<string, TravelMode> = {
  driving: 'CAR', car: 'CAR', bike: 'BICYCLE', cycling: 'BICYCLE', bicycle: 'BICYCLE',
  moto: 'MOTORCYCLE', motorcycle: 'MOTORCYCLE', foot: 'PEDESTRIAN', walking: 'PEDESTRIAN', truck: 'TRUCK',
}

export async function getRoute(lat1: number, lon1: number, lat2: number, lon2: number, profile: string = 'driving') {
  const mode = MODES[String(profile).toLowerCase()] ?? 'CAR'
  try {
    const r = await routeBetween([{ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 }], mode)
    if (!r?.geometry) throw new Error('No routes found')
    return { routes: [{ distance: r.distanceMeters, duration: r.durationSeconds, geometry: r.geometry }] }
  } catch (error: any) {
    if (error?.code === 'ECONNABORTED') throw new Error(translate('services.routing.le_service_de_calcul_d'))
    if (!error?.response) throw new Error(translate('services.routing.impossible_de_contacter_le_service'))
    throw error
  }
}
