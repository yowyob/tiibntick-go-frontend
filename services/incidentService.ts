import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

const API_URL = '/api/v1/incidents'

/**
 * Types qu'un livreur peut déclarer, en français courant. Le Core n'en accepte qu'une partie (`GET /api/v1/incidents/declarable-types` :
 * les détections automatiques, les types réservés à l'agence ou à la plateforme sont refusés en 422) : la liste affichée est
 * l'intersection de celle-ci et de la réponse du Core (`declarableIncidentTypes`).
 */
export const INCIDENT_TYPE_OPTIONS = lazyValue(() => ([
  { value: 'DRIVER_VOLUNTARY_WITHDRAWAL_BEFORE_PICKUP', label: translate('services.incidentservice.type_driver_voluntary_withdrawal_before_pickup') },
  { value: 'DRIVER_VOLUNTARY_WITHDRAWAL_AFTER_PICKUP', label: translate('services.incidentservice.type_driver_voluntary_withdrawal_after_pickup') },
  { value: 'DRIVER_SUDDEN_UNAVAILABILITY', label: translate('services.incidentservice.type_driver_sudden_unavailability') },
  { value: 'DRIVER_ACCIDENT_PHYSICAL', label: translate('services.incidentservice.type_driver_accident_physical') },
  { value: 'DRIVER_PHONE_DEAD', label: translate('services.incidentservice.type_driver_phone_dead') },
  { value: 'DRIVER_NETWORK_LOSS', label: translate('services.incidentservice.type_driver_network_loss') },
  { value: 'DRIVER_GPS_LOSS', label: translate('services.incidentservice.type_driver_gps_loss') },
  { value: 'DRIVER_REFUSED_DANGEROUS_ZONE', label: translate('services.incidentservice.type_driver_refused_dangerous_zone') },
  { value: 'VEHICLE_ENGINE_FAILURE', label: translate('services.incidentservice.type_vehicle_engine_failure') },
  { value: 'VEHICLE_BRAKE_FAILURE', label: translate('services.incidentservice.type_vehicle_brake_failure') },
  { value: 'VEHICLE_TIRE_PUNCTURE', label: translate('services.incidentservice.type_vehicle_tire_puncture') },
  { value: 'VEHICLE_FUEL_SHORTAGE', label: translate('services.incidentservice.type_vehicle_fuel_shortage') },
  { value: 'VEHICLE_BATTERY_DEAD', label: translate('services.incidentservice.type_vehicle_battery_dead') },
  { value: 'VEHICLE_COLLISION_MINOR', label: translate('services.incidentservice.type_vehicle_collision_minor') },
  { value: 'VEHICLE_COLLISION_MAJOR', label: translate('services.incidentservice.type_vehicle_collision_major') },
  { value: 'CLIENT_ABSENT_AT_DELIVERY', label: translate('services.incidentservice.type_client_absent_at_delivery') },
  { value: 'CLIENT_PHONE_UNREACHABLE', label: translate('services.incidentservice.type_client_phone_unreachable') },
  { value: 'CLIENT_REFUSED_RECEPTION', label: translate('services.incidentservice.type_client_refused_reception') },
  { value: 'CLIENT_WRONG_ADDRESS', label: translate('services.incidentservice.type_client_wrong_address') },
  { value: 'CLIENT_INCOMPLETE_ADDRESS', label: translate('services.incidentservice.type_client_incomplete_address') },
  { value: 'PARCEL_PHYSICALLY_DAMAGED', label: translate('services.incidentservice.type_parcel_physically_damaged') },
  { value: 'PARCEL_WET_WATER_DAMAGE', label: translate('services.incidentservice.type_parcel_wet_water_damage') },
  { value: 'PARCEL_PARTIAL_LOSS', label: translate('services.incidentservice.type_parcel_partial_loss') },
  { value: 'PARCEL_TOTAL_LOSS', label: translate('services.incidentservice.type_parcel_total_loss') },
  { value: 'GEO_ROAD_FLOODED', label: translate('services.incidentservice.type_geo_road_flooded') },
  { value: 'GEO_MANIFESTATION_BLOCKING', label: translate('services.incidentservice.type_geo_manifestation_blocking') },
  { value: 'REGULATORY_POLICE_CONTROL', label: translate('services.incidentservice.type_regulatory_police_control') },
] as const))

/** Les types de {@link INCIDENT_TYPE_OPTIONS} que le Core laisse effectivement déclarer ; la liste complète si le Core ne répond pas. */
export async function declarableIncidentTypes(): Promise<{ value: string; label: string }[]> {
  const all = [...INCIDENT_TYPE_OPTIONS]
  try {
    const res = await apiClient.get<string[]>(`${API_URL}/declarable-types`)
    const allowed = new Set(Array.isArray(res.data) ? res.data : [])
    const kept = all.filter((o) => allowed.has(o.value))
    return kept.length ? kept : all
  } catch {
    return all
  }
}

export type FreelancerIncidentType = (typeof INCIDENT_TYPE_OPTIONS)[number]['value']

export type IncidentPlatform = 'GO' | 'FREELANCER'
export type IncidentActorRole = 'FREELANCER_DRIVER'

export interface ReportIncidentPayload {
  tenantId: string
  agencyId?: string | null
  missionId: string
  platform: IncidentPlatform
  type: FreelancerIncidentType | string
  description: string
  reportedByActorId: string
  reportedByRole: IncidentActorRole
  affectedParcelIds?: string[]
  currentLat?: number
  currentLng?: number
}

export interface IncidentResponse {
  id: string
  referenceCode: string
  tenantId: string
  agencyId?: string | null
  missionId: string
  platform: string
  category?: string
  type: string
  severity?: string
  status: string
  resolutionMode?: string
  description: string
  affectedParcelIds?: string[]
  multiParcelIncident?: boolean
  ownBlockchainChainId?: string
  reportedAt?: string
  resolvedAt?: string | null
  closedAt?: string | null
  lastEscalationLevel?: number
  autoResolutionAttempts?: number
  interAgencyInvolved?: boolean
  riskScore?: number | null
  slaBreached?: boolean
  reportedByActorId?: string
  responsibleOrgId?: string | null
  responsibleOrgType?: string | null
  trackingCode?: string | null
}

export interface IncidentTimelineEntry {
  id: string
  incidentId: string
  eventType: string
  occurredAt: string
  performedByActorId?: string
  performedByRole?: string
  payload?: string
  blockchainTxHash?: string
  blockchainChainRef?: string
  writtenOnParcelChain?: boolean
  writtenOnIncidentChain?: boolean
}

export interface IncidentBlockchainRecord {
  id: string
  incidentId: string
  chainId?: string
  blockIndex?: number
  previousHash?: string
  currentHash?: string
  eventType?: string
  payload?: string
  createdAt?: string
  nonce?: number
  verified?: boolean
}

export interface AttachIncidentEvidencePayload {
  evidenceType: 'PHOTO' | 'VIDEO' | 'GPS_TRACE' | 'DIGITAL_SIGNATURE' | 'DOCUMENT_SCAN' | string
  fileUrl: string
  mimeType: string
  capturedByActorId: string
  capturedByRole: IncidentActorRole
  sha256Checksum?: string
  latitude?: number
  longitude?: number
}

export async function reportIncident(payload: ReportIncidentPayload): Promise<IncidentResponse> {
  const response = await apiClient.post<IncidentResponse>(API_URL, payload)
  return response.data
}

export async function listMyIncidents(params: {
  tenantId: string
  status?: string
  page?: number
  size?: number
}): Promise<IncidentResponse[]> {
  const response = await apiClient.get<IncidentResponse[]>(API_URL, {
    params: {
      tenantId: params.tenantId,
      status: params.status,
      page: params.page ?? 0,
      size: params.size ?? 50,
    },
  })
  return Array.isArray(response.data) ? response.data : []
}

export async function getIncidentById(id: string): Promise<IncidentResponse> {
  const response = await apiClient.get<IncidentResponse>(`${API_URL}/${id}`)
  return response.data
}

export async function getIncidentTimeline(id: string): Promise<IncidentTimelineEntry[]> {
  const response = await apiClient.get<IncidentTimelineEntry[]>(`${API_URL}/${id}/timeline`)
  return Array.isArray(response.data) ? response.data : []
}

export async function getIncidentBlockchain(id: string): Promise<IncidentBlockchainRecord[]> {
  const response = await apiClient.get<IncidentBlockchainRecord[]>(`${API_URL}/${id}/blockchain`)
  return Array.isArray(response.data) ? response.data : []
}

export async function attachIncidentEvidence(
  incidentId: string,
  payload: AttachIncidentEvidencePayload,
): Promise<void> {
  await apiClient.post(`${API_URL}/${incidentId}/evidence`, payload)
}

export function incidentTypeLabel(type: string): string {
  return INCIDENT_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

/** Actions de gestion (permission incident:manage côté Core : médiateur / gestionnaire). */
export async function resolveIncident(
  incidentId: string,
  payload: { resolvedByActorId: string; resolutionMode: string; resolutionNotes?: string },
): Promise<IncidentResponse> {
  return (await apiClient.post<IncidentResponse>(`${API_URL}/${incidentId}/resolve`, payload)).data
}

export async function closeIncident(incidentId: string, closedByActorId: string): Promise<IncidentResponse> {
  return (
    await apiClient.post<IncidentResponse>(`${API_URL}/${incidentId}/close`, null, { params: { closedByActorId } })
  ).data
}
