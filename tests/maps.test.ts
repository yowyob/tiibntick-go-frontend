import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { absolutizeStyle, routeCoordinates } from '@/lib/mapGeometry'
import { fromPlace, mergeSuggestions } from '@/lib/addressSearch'
import { autocompletePlaces, nearbyRelays, routeBetween } from '@/services/maps'
import { getRoute } from '@/services/routing'

describe('cartographie par le Core (D-226)', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it("le style : les tuiles du Core deviennent absolues et passent par la passerelle du front, les autres adresses restent", () => {
    const style = { sources: { m: { tiles: ['/api/v1/gofp/maps/tiles/basemap/{z}/{x}/{y}'] }, x: { tiles: ['https://autre/{z}.pbf'] }, g: { type: 'geojson' } } }
    const out = absolutizeStyle(style, 'https://go.example')
    expect(out.sources.m.tiles).toEqual(['https://go.example/api/core-gateway/api/v1/gofp/maps/tiles/basemap/{z}/{x}/{y}'])
    expect(out.sources.x.tiles).toEqual(['https://autre/{z}.pbf'])
    expect(style.sources.m.tiles[0].startsWith('/')).toBe(true) // le style reçu n'est pas modifié
  })

  it('lit la géométrie d\'un trajet sous toutes ses formes, sans lever d\'erreur sur le reste', () => {
    const line = [[11.5, 3.8], [11.6, 3.9]]
    expect(routeCoordinates({ type: 'Feature', geometry: { coordinates: line } })).toEqual(line)
    expect(routeCoordinates({ routes: [{ geometry: { coordinates: line } }] })).toEqual(line)
    expect(routeCoordinates({ coordinates: line })).toEqual(line)
    expect(routeCoordinates(null)).toEqual([])
    expect(routeCoordinates({ foo: 1 })).toEqual([])
  })

  it('getRoute passe par le Core, convertit le mode et garde la forme que les écrans lisaient', async () => {
    client.post.mockResolvedValue({ data: { distanceMeters: 9420, durationSeconds: 1080, geometry: { type: 'LineString', coordinates: [[11.5, 3.8]] } } })
    const r = await getRoute(3.89, 11.51, 3.82, 11.52, 'bike')
    expect(client.post).toHaveBeenCalledWith('/api/v1/gofp/maps/route', { waypoints: [{ lat: 3.89, lon: 11.51 }, { lat: 3.82, lon: 11.52 }], mode: 'BICYCLE' })
    expect(r.routes[0]).toMatchObject({ distance: 9420, duration: 1080 })
    await getRoute(1, 2, 3, 4)
    expect(client.post.mock.calls[1][1].mode).toBe('CAR')
  })

  it("getRoute dit clairement quand le Core est injoignable et laisse passer un refus du Core", async () => {
    client.post.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { request: {} }))
    await expect(getRoute(1, 2, 3, 4)).rejects.toThrow(/contacter/i)
    const refused = Object.assign(new Error('403'), { response: { status: 403 } })
    client.post.mockRejectedValueOnce(refused)
    await expect(getRoute(1, 2, 3, 4)).rejects.toBe(refused)
  })

  it("l'autocomplétion n'appelle pas le Core pour moins de 2 caractères et rend la liste telle quelle", async () => {
    expect(await autocompletePlaces(' a ')).toEqual([])
    expect(client.get).not.toHaveBeenCalled()
    client.get.mockResolvedValue({ data: [{ label: 'Pharmacie', ref: 'osm:n9', lat: 3.86, lon: 11.51 }] })
    expect(await autocompletePlaces('pharm', { lat: 3.86, lon: 11.51 })).toHaveLength(1)
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/maps/autocomplete', { params: { prefix: 'pharm', lat: 3.86, lon: 11.51 } })
  })

  it('un lieu de la plateforme devient une suggestion d\'adresse ; les adresses connues passent devant, sans doublon', () => {
    const place = fromPlace({ label: 'Pharmacie du Centre', ref: 'osm:n9', lat: 3.86, lon: 11.51 }, 'Yaoundé')!
    expect(place).toMatchObject({ id: 'maas:osm:n9', street: 'Pharmacie du Centre', city: 'Yaoundé', latitude: 3.86, longitude: 11.51 })
    expect(fromPlace({ label: '  ' })).toBeNull()
    const saved = { id: 'a1', street: 'pharmacie du centre', city: 'Yaoundé', district: 'Bastos', country: 'CM' }
    const merged = mergeSuggestions([saved], [place, fromPlace({ label: 'Marché Mokolo', lat: 3.87, lon: 11.5 })!])
    expect(merged.map((s) => s.street)).toEqual(['pharmacie du centre', 'Marché Mokolo'])
    expect(mergeSuggestions([], Array.from({ length: 20 }, (_, i) => fromPlace({ label: `L${i}` })!))).toHaveLength(8)
  })

  it('relais proches : appelle la route du Core avec la position et le rayon', async () => {
    client.get.mockResolvedValue({ data: [{ relayPoint: { id: 'r1', name: 'Boutique' }, distanceKm: 0.4, distanceKind: 'STRAIGHT' }] })
    const out = await nearbyRelays(3.86, 11.51, 5, 3)
    expect(out[0].distanceKm).toBe(0.4)
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/relay-point-profiles/nearby', { params: { lat: 3.86, lon: 11.51, radiusKm: 5, limit: 3 } })
    client.get.mockResolvedValue({ data: 'oops' })
    expect(await nearbyRelays(1, 2)).toEqual([])
  })

  it('routeBetween envoie les points et le mode tels quels', async () => {
    client.post.mockResolvedValue({ data: { distanceMeters: 1, durationSeconds: 1, geometry: { type: 'LineString', coordinates: [] } } })
    await routeBetween([{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }], 'MOTORCYCLE')
    expect(client.post).toHaveBeenCalledWith('/api/v1/gofp/maps/route', { waypoints: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }], mode: 'MOTORCYCLE' })
  })
})

describe('choix du relais : proches d\'abord', () => {
  beforeEach(() => { client.get.mockReset() })

  it('sans position : la liste complète ; avec position : les relais proches avec leur distance', async () => {
    const { listRelayChoicesNear } = await import('@/services/relayDirectoryService')
    client.get.mockResolvedValue({ data: [{ id: 'r9', name: 'Loin', street: 'Rue' }] })
    expect((await listRelayChoicesNear()).map((r) => r.id)).toEqual(['r9'])
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/relay-point-profiles/active-approved')

    client.get.mockReset()
    client.get.mockResolvedValue({ data: [{ relayPoint: { id: 'r1', name: 'Boutique', city: 'Yaoundé' }, distanceKm: 0.4, distanceKind: 'STRAIGHT' }] })
    const near = await listRelayChoicesNear({ latitude: 3.86, longitude: 11.51 })
    expect(near).toEqual([expect.objectContaining({ id: 'r1', name: 'Boutique', distanceKm: 0.4 })])
  })

  it('aucun relais dans le rayon, ou Core sans la route : on retombe sur la liste complète', async () => {
    const { listRelayChoicesNear } = await import('@/services/relayDirectoryService')
    for (const first of [Promise.resolve({ data: [] }), Promise.reject(new Error('404'))]) {
      client.get.mockReset()
      client.get.mockImplementationOnce(() => first).mockResolvedValueOnce({ data: [{ id: 'r9', name: 'Loin' }] })
      expect((await listRelayChoicesNear({ latitude: 3.86, longitude: 11.51 })).map((r) => r.id)).toEqual(['r9'])
    }
  })
})
