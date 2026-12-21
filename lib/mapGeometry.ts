/** Fonctions pures de la carte (testables sans navigateur) — voir components/MapView.tsx. */
export const GATEWAY = '/api/core-gateway'

export function routeCoordinates(routeData: any): number[][] {
  if (!routeData) return []
  try {
    if (routeData.type === 'Feature' && routeData.geometry?.coordinates) return routeData.geometry.coordinates
    if (routeData.routes?.[0]?.geometry?.coordinates) return routeData.routes[0].geometry.coordinates
    if (Array.isArray(routeData.coordinates)) return routeData.coordinates
  } catch {
    /* géométrie illisible : pas de trait */
  }
  return []
}

/** Ajoute l'adresse de la passerelle et l'adresse du site aux tuiles du style (les workers exigent des adresses absolues). */
export function absolutizeStyle(style: any, origin: string): any {
  const next = JSON.parse(JSON.stringify(style))
  for (const source of Object.values<any>(next.sources ?? {})) {
    if (Array.isArray(source.tiles)) {
      source.tiles = source.tiles.map((u: string) => (u.startsWith('/') ? `${origin}${GATEWAY}${u}` : u))
    }
  }
  return next
}
