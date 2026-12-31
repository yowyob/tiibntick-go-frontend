import { PARCEL_ONLY_STATUSES, canonicalStatus, isTrackingFinal } from '@/lib/deliveryStatus'
import { openAuthedEventStream } from '@/lib/authedEventStream'
import type { DeliveryStatus, TrackingResponseDTO } from '@/services/deliveryService'
import { appLocale } from '@/lib/formatDate'

/**
 * Suivi en direct d'un colis par son code de suivi : flux SSE du Core
 * (`GET /api/v1/realtime/sse/tracking/{code}`) + relève REST périodique en filet de sécurité.
 *
 * Le flux porte deux sortes de messages :
 *  - changement d'état de la mission  {missionId, trackingCode, previousStatus, newStatus, occurredAt}
 *  - ETA live                          {missionId, currentCoordinates{latitude,longitude},
 *                                       etaInterval{lowerBound,upperBound}, remainingDistanceKm,
 *                                       remainingTimeMin, broadcastAt}
 */
export interface LiveTrackingEvent {
  status?: string
  /** Heure d'arrivée estimée prête à afficher (HH:mm), ou texte « ~N min ». */
  estimatedArrival?: string
  remainingMinutes?: number
  remainingKm?: number
  position?: { lat: number; lng: number }
}

const KNOWN_STATUSES = [
  'PENDING', 'CREATED', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'AT_RELAY_HUB', 'AT_RELAY_POINT',
  'OUT_FOR_DELIVERY', 'DELIVERY_ATTEMPT_FAILED', 'DELIVERED', 'FAILED', 'CANCELLED',
  'INCIDENT_REPORTED', 'PAUSED_BY_INCIDENT', 'INCIDENT_HANDOVER', 'TIMED_OUT', 'SLA_BREACHED',
  ...PARCEL_ONLY_STATUSES,
]

function formatTime(iso: string): string | undefined {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return undefined
  return d.toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' })
}

/** Lit un message du flux ; `null` pour tout ce qui n'est pas exploitable (jamais d'exception). */
export function parseLiveTrackingEvent(raw: string): LiveTrackingEvent | null {
  let json: any
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  if (!json || typeof json !== 'object') return null
  const ev: LiveTrackingEvent = {}

  const status = typeof json.newStatus === 'string' ? json.newStatus.toUpperCase() : undefined
  if (status && KNOWN_STATUSES.includes(status)) ev.status = canonicalStatus(status)

  const pos = json.currentCoordinates
  if (pos && Number.isFinite(pos.latitude) && Number.isFinite(pos.longitude)) {
    ev.position = { lat: Number(pos.latitude), lng: Number(pos.longitude) }
  }
  if (Number.isFinite(json.remainingTimeMin)) {
    ev.remainingMinutes = Number(json.remainingTimeMin)
    const upper = json.etaInterval?.upperBound
    const lower = json.etaInterval?.lowerBound
    ev.estimatedArrival =
      (typeof lower === 'string' && typeof upper === 'string' && formatTime(upper)) ||
      `~${Math.round(ev.remainingMinutes)} min`
  }
  if (Number.isFinite(json.remainingDistanceKm)) ev.remainingKm = Number(json.remainingDistanceKm)

  return Object.keys(ev).length > 0 ? ev : null
}

/** Applique un événement au suivi affiché, sans jamais reculer depuis un état final. */
export function applyLiveTrackingEvent(current: TrackingResponseDTO, ev: LiveTrackingEvent): TrackingResponseDTO {
  const next: TrackingResponseDTO = { ...current }
  if (ev.status && !isTrackingFinal(current.status)) next.status = ev.status as DeliveryStatus
  if (ev.estimatedArrival) next.estimatedArrival = ev.estimatedArrival
  if (ev.remainingKm != null) next.distance = `${ev.remainingKm.toFixed(1)} km`
  if (ev.position) {
    next.freelancerLatitude = ev.position.lat
    next.freelancerLongitude = ev.position.lng
  }
  return next
}

/** Ouvre le flux d'un code de suivi ; retourne la fonction d'arrêt. */
export function startLiveTracking(
  trackingCode: string,
  getToken: () => string | null,
  onEvent: (ev: LiveTrackingEvent) => void,
  onStatus?: (status: 'open' | 'error', detail?: string) => void,
): () => void {
  return openAuthedEventStream(
    `/api/core-gateway/api/v1/realtime/sse/tracking/${encodeURIComponent(trackingCode)}`,
    getToken,
    (data) => {
      const ev = parseLiveTrackingEvent(data)
      if (ev) onEvent(ev)
    },
    onStatus,
  )
}
