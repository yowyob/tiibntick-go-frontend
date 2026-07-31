import apiClient from '@/lib/axios'

const API_URL = '/api/v1/incidents'

/** Sous-ensemble validé pour Go/Freelancer (hors catalogue agence 140+). */
export const INCIDENT_TYPE_OPTIONS = [
  { value: 'FREELANCER_OFFLINE_SUDDEN', label: 'Hors ligne soudain' },
  { value: 'FREELANCER_NO_EQUIPMENT', label: 'Équipement manquant' },
  { value: 'FREELANCER_FRAUD_GEOLOCATION', label: 'Fraude géolocalisation' },
  { value: 'FREELANCER_REPUTATION_INSUFFICIENT', label: 'Réputation insuffisante' },
  { value: 'FREELANCER_ABANDONED_MID_DELIVERY', label: 'Abandon en cours de livraison' },
  { value: 'SLA_BREACH_TRAFFIC_DELAY', label: 'Retard (trafic)' },
  { value: 'PARCEL_PHYSICALLY_DAMAGED', label: 'Colis endommagé' },
  { value: 'DRIVER_GPS_LOSS', label: 'Perte GPS' },
  { value: 'VEHICLE_TIRE_PUNCTURE', label: 'Problème véhicule (crevaison)' },
  { value: 'VEHICLE_ENGINE_FAILURE', label: 'Panne moteur' },
] as const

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
  return INCIDENT_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type
}
