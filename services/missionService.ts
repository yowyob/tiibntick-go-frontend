import apiClient from '@/lib/axios'

const DELIVERIES_URL = '/api/v1/deliveries'

/**
 * « Missions » UI = livraisons gofp du livreur
 * (GET /api/v1/deliveries/freelancer/{id}) — pas de /api/missions Core.
 */

export interface MissionResponseDTO {
  id: string
  title: string
  description: string
  status: string
  amount: number
  shipperFirstName: string
  shipperLastName: string
  shipperEmail: string
  announcementId?: string
  trackingCode?: string
  pickupAddress: {
    street?: string
    district?: string
    city?: string
    latitude?: number
    longitude?: number
  }
  deliveryAddress: {
    street?: string
    district?: string
    city?: string
    latitude?: number
    longitude?: number
  }
  packet: {
    designation?: string
    weight?: number
    length?: number
    width?: number
    height?: number
    description?: string
  }
  distance: number | null
  duration: number | null
  transportMethod: string
  paymentMethod: string
  assignedToId: string | null
  createdAt: string
  updatedAt: string
}

function normalizeDelivery(d: any): MissionResponseDTO {
  return {
    id: String(d.id),
    announcementId: d.announcementId != null ? String(d.announcementId) : undefined,
    trackingCode: d.trackingCode,
    title: d.announcementTitle || `Livraison ${String(d.id).slice(0, 8)}`,
    description: '',
    status: d.status || 'PENDING',
    amount: Number(d.tarif ?? d.amount ?? 0),
    shipperFirstName: '',
    shipperLastName: '',
    shipperEmail: '',
    pickupAddress: {},
    deliveryAddress: {},
    packet: {},
    distance: d.distanceKm != null ? Number(d.distanceKm) : null,
    duration: d.duration != null ? Number(d.duration) : null,
    transportMethod: '',
    paymentMethod: '',
    assignedToId: d.freelancerId != null ? String(d.freelancerId) : null,
    createdAt: d.createdAt || '',
    updatedAt: d.updatedAt || '',
  }
}

/** Liste les livraisons du livreur (remplace GET /api/missions). */
export async function getMissions(freelancerId?: string): Promise<MissionResponseDTO[]> {
  if (!freelancerId) return []
  try {
    const res = await apiClient.get(`${DELIVERIES_URL}/freelancer/${freelancerId}`)
    return (Array.isArray(res.data) ? res.data : []).map(normalizeDelivery)
  } catch (error) {
    console.error('Failed to fetch deliveries (missions):', error)
    return []
  }
}

/**
 * Accepter une « mission » = répondre / candidater à l'annonce liée.
 * Préférer subscribeToAnnouncement côté UI annonces.
 */
export async function acceptMission(missionId: string, freelancerId: string): Promise<boolean> {
  try {
    // missionId ici = deliveryId ; on ne peut pas « accept » une delivery déjà créée.
    // Conservé pour compat UI : no-op réussi si delivery existe pour ce freelancer.
    const res = await apiClient.get(`${DELIVERIES_URL}/${missionId}`)
    const d = res.data
    return d?.freelancerId != null && String(d.freelancerId) === String(freelancerId)
  } catch (error) {
    console.error('Failed to accept mission:', error)
    return false
  }
}
