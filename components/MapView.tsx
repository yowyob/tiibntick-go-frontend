'use client'
import { useEffect, useRef, useState } from 'react'
import maplibregl, { type Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl'
import { absolutizeStyle, GATEWAY, routeCoordinates } from '@/lib/mapGeometry'
import 'maplibre-gl/dist/maplibre-gl.css'
import apiClient from '@/lib/axios'
import { MAPS_BASE } from '@/services/maps'
import { useT } from '@/context/I18nContext'

/**
 * Carte vectorielle (MapLibre GL) alimentée par Yowyob Location & Maps, par le Core (D-226).
 *   - le style vient de `GET /api/v1/gofp/maps/style` ; ses tuiles pointent vers le Core, jamais vers un tiers ;
 *   - chaque tuile est demandée par la passerelle de ce front (`/api/core-gateway`) avec le jeton de la personne.
 * Même interface que l'ancienne carte Leaflet : `center` et `position` sont [latitude, longitude].
 */
type LatLng = [number, number]
type Marker = { position: LatLng; label?: string; color?: string }
type Props = {
  center?: LatLng
  zoom?: number
  markers?: Marker[]
  /** Un GeoJSON Feature, une réponse {routes:[{geometry}]}, une géométrie, ou null. */
  route?: unknown
  className?: string
}

const ROUTE_SOURCE = 'tnt-route'
const FALLBACK_SOURCE = 'tnt-route-fallback'
/** Fond neutre quand le style ne peut pas être chargé : les repères et le trajet restent visibles. */
const BLANK_STYLE: StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef1f4' } }] }

function dot(color: string): HTMLElement {
  const el = document.createElement('div')
  el.style.cssText = `background:${color};width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35),0 0 0 4px ${color}33`
  return el
}

export default function MapView({ center = [5.33, -4.03], zoom = 12, markers = [], route = null, className }: Props) {
  const tr = useT()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [basemapDown, setBasemapDown] = useState(false)

  // Création de la carte, une seule fois.
  useEffect(() => {
    if (!box.current) return
    let cancelled = false
    const created = new maplibregl.Map({
      container: box.current,
      style: BLANK_STYLE,
      center: [center[1], center[0]],
      zoom,
      attributionControl: { compact: true, customAttribution: '© OpenStreetMap · Yowyob Location & Maps' },
      // Les tuiles passent par la passerelle du front : elles portent le jeton de la personne connectée.
      transformRequest: (url) => {
        if (!url.includes(`${GATEWAY}${MAPS_BASE}/`)) return { url }
        const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null
        return token ? { url, headers: { Authorization: `Bearer ${token.trim()}` } } : { url }
      },
    })
    map.current = created
    created.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    created.on('load', () => !cancelled && setReady(true))
    created.on('error', (e) => {
      const status = (e as any)?.error?.status
      if (status === 401 || status === 403 || status === 502 || status === 503) setBasemapDown(true)
    })
    apiClient
      .get(`${MAPS_BASE}/style`)
      .then(({ data }) => {
        if (cancelled || !data?.sources) throw new Error('style')
        created.setStyle(absolutizeStyle(data, window.location.origin))
      })
      .catch(() => !cancelled && setBasemapDown(true))
    return () => {
      cancelled = true
      created.remove()
      map.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Repères, trajet et cadrage : refaits à chaque changement (et après un changement de style, qui efface les couches).
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const coords = routeCoordinates(route)
    const draw = () => {
      for (const id of ['route-casing', 'route-line', 'route-fallback']) if (m.getLayer(id)) m.removeLayer(id)
      for (const id of [ROUTE_SOURCE, FALLBACK_SOURCE]) if (m.getSource(id)) m.removeSource(id)
      if (coords.length > 1) {
        m.addSource(ROUTE_SOURCE, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } } })
        m.addLayer({ id: 'route-casing', type: 'line', source: ROUTE_SOURCE, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 } })
        m.addLayer({ id: 'route-line', type: 'line', source: ROUTE_SOURCE, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#f97316', 'line-width': 5, 'line-opacity': 0.9 } })
      } else if (markers.length >= 2) {
        const [a, b] = markers
        m.addSource(FALLBACK_SOURCE, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[a.position[1], a.position[0]], [b.position[1], b.position[0]]] } } })
        m.addLayer({ id: 'route-fallback', type: 'line', source: FALLBACK_SOURCE, paint: { 'line-color': '#f97316', 'line-width': 3, 'line-opacity': 0.6, 'line-dasharray': [3, 3] } })
      }
    }
    if (m.isStyleLoaded()) draw()
    else m.once('styledata', draw)

    const placed = markers.map((mk) => {
      const popup = mk.label ? new maplibregl.Popup({ offset: 14 }).setText(mk.label) : undefined // setText : jamais de HTML venu des données
      const marker = new maplibregl.Marker(mk.color ? { element: dot(mk.color) } : {}).setLngLat([mk.position[1], mk.position[0]])
      if (popup) marker.setPopup(popup)
      return marker.addTo(m)
    })

    const points: Array<[number, number]> = [...markers.map((mk) => [mk.position[1], mk.position[0]] as [number, number]), ...coords.map((c) => [c[0], c[1]] as [number, number])]
    if (points.length > 0) {
      const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]))
      m.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 0 })
    }
    return () => placed.forEach((p) => p.remove())
  }, [ready, markers, route])

  return (
    <div className={`relative h-full w-full ${className || ''}`}>
      <div ref={box} className="h-full w-full" />
      {basemapDown && (
        <p role="status" className="pointer-events-none absolute bottom-2 left-2 rounded bg-white/90 px-2 py-1 text-xs text-gray-600 shadow">
          {tr('map.basemap_unavailable')}
        </p>
      )}
    </div>
  )
}
