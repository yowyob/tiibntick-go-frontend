import apiClient from '@/lib/axios'
import { getAnnouncementById } from '@/services/announcementService'
import { getDeliveryPerson } from '@/services/deliveryPersonService'

const DELIVERIES_URL = '/api/v1/deliveries'
const EVALUATIONS_URL = '/api/v1/evaluations'

export type DeliveryStatus = 'PENDING' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED'

/** Forme UI historique du suivi (page /livraison/[id]/suivi). */
export interface TrackingResponseDTO {
  id: string
  status: DeliveryStatus
  estimatedArrival?: string
  distance?: string
  createdAt: string
  colis: {
    designation: string
    poids?: string
    dimensions?: string
    photoPacket?: string
  }
  livreur: {
    id: string
    prenom: string
    nom: string
    telephone: string
    vehicule?: string
    rating?: number
  }
  from: {
    label: string
    lat?: number
    lng?: number
  }
  to: {
    label: string
    lat?: number
    lng?: number
  }
  /** Champs gofp bruts (optionnels). */
  deliveryId?: string
  announcementId?: string
  trackingCode?: string
  freelancerLatitude?: number
  freelancerLongitude?: number
}

export interface RatingPayload {
  announcementId: string
  role: 'client' | 'livreur'
  rating: number
  comment?: string
  tags?: string[]
  /** Requis côté gofp EvaluationDTO — résolus auto si absents. */
  evaluatorId?: string
  evaluatedId?: string
  deliveryId?: string
}

export interface RatingResponseDTO {
  id: string
  announcementId?: string
  deliveryId?: string
  role?: string
  type?: string
  rating: number
  comment?: string
  tags?: string[]
  createdAt: string
  evaluatorId?: string
  evaluatedId?: string
}

function normalizeStatus(status: unknown): DeliveryStatus {
  const s = String(status || 'PENDING').toUpperCase()
  if (s === 'PICKED_UP' || s === 'IN_TRANSIT' || s === 'DELIVERED' || s === 'CANCELLED') {
    return s
  }
  return 'PENDING'
}

function addrLabel(addr: any): string {
  if (!addr) return '—'
  return [addr.street, addr.district, addr.city].filter(Boolean).join(', ') || '—'
}

/**
 * Tracking gofp : GET /api/v1/deliveries/tracking/announcement/{announcementId}
 * Enrichi avec annonce + profil livreur pour l'UI existante.
 */
export async function getAnnouncementTracking(announcementId: string): Promise<TrackingResponseDTO> {
  const trackingRes = await apiClient.get(`${DELIVERIES_URL}/tracking/announcement/${announcementId}`)
  const t = trackingRes.data || {}

  let announcement: Awaited<ReturnType<typeof getAnnouncementById>> | null = null
  let livreur: any = null
  try {
    announcement = await getAnnouncementById(announcementId)
  } catch {
    /* tracking seul suffit pour la carte */
  }
  const freelancerId =
    t.freelancerId != null
      ? String(t.freelancerId)
      : announcement?.assignedDeliveryPersonId
  if (freelancerId) {
    try {
      livreur = await getDeliveryPerson(freelancerId)
    } catch {
      /* ignore */
    }
  }

  const packet = announcement?.packet
  return {
    id: String(t.deliveryId ?? t.announcementId ?? announcementId),
    deliveryId:
      t.deliveryId != null
        ? String(t.deliveryId)
        : announcement?.deliveryId != null
          ? String(announcement.deliveryId)
          : undefined,
    announcementId: String(t.announcementId ?? announcementId),
    trackingCode: t.trackingCode ?? announcement?.trackingCode,
    status: normalizeStatus(t.status ?? announcement?.deliveryStatus),
    createdAt: announcement?.createdAt || new Date().toISOString(),
    distance: announcement?.distance != null ? `${announcement.distance} km` : undefined,
    colis: {
      designation: packet?.designation || announcement?.title || 'Colis',
      poids: packet?.weight != null ? `${packet.weight} kg` : undefined,
      dimensions:
        packet?.length != null
          ? `${packet.length}×${packet.width}×${packet.height ?? packet.thickness ?? '?'} cm`
          : undefined,
      photoPacket: packet?.photoPacket,
    },
    livreur: {
      id: freelancerId || '',
      prenom: livreur?.firstName || announcement?.assignedDeliveryPersonFirstName || 'Livreur',
      nom: livreur?.lastName || announcement?.assignedDeliveryPersonLastName || '',
      telephone:
        livreur?.phone || announcement?.assignedDeliveryPersonPhone || '',
      vehicule: livreur?.vehicleType || livreur?.logisticsType,
    },
    from: {
      label: addrLabel(announcement?.pickupAddress),
      lat: t.pickupLatitude ?? announcement?.pickupAddress?.latitude,
      lng: t.pickupLongitude ?? announcement?.pickupAddress?.longitude,
    },
    to: {
      label: addrLabel(announcement?.deliveryAddress),
      lat: t.deliveryLatitude ?? announcement?.deliveryAddress?.latitude,
      lng: t.deliveryLongitude ?? announcement?.deliveryAddress?.longitude,
    },
    freelancerLatitude: t.freelancerLatitude,
    freelancerLongitude: t.freelancerLongitude,
  }
}

/**
 * Notation gofp : POST /api/v1/evaluations
 * type CLIENT_TO_DP | DP_TO_CLIENT
 */
export async function submitRating(payload: RatingPayload): Promise<RatingResponseDTO> {
  let deliveryId = payload.deliveryId
  let evaluatedId = payload.evaluatedId

  if (!deliveryId || !evaluatedId) {
    const deliveryRes = await apiClient.get(
      `${DELIVERIES_URL}/announcement/${payload.announcementId}`,
    )
    const delivery = deliveryRes.data
    deliveryId = deliveryId || (delivery?.id != null ? String(delivery.id) : undefined)
    evaluatedId =
      evaluatedId ||
      (payload.role === 'client'
        ? delivery?.freelancerId != null
          ? String(delivery.freelancerId)
          : undefined
        : delivery?.clientId != null
          ? String(delivery.clientId)
          : undefined)
  }

  if (!deliveryId || !evaluatedId) {
    try {
      const ann = await getAnnouncementById(payload.announcementId)
      if (!evaluatedId) {
        evaluatedId =
          payload.role === 'client'
            ? ann.assignedDeliveryPersonId
            : ann.clientId
      }
    } catch {
      /* ignore */
    }
  }

  if (!payload.evaluatorId) {
    throw new Error('evaluatorId requis pour soumettre une évaluation Core')
  }
  if (!deliveryId || !evaluatedId) {
    throw new Error('Impossible de résoudre deliveryId / evaluatedId pour l’évaluation')
  }

  const type = payload.role === 'client' ? 'CLIENT_TO_DP' : 'DP_TO_CLIENT'
  const res = await apiClient.post(EVALUATIONS_URL, {
    deliveryId,
    evaluatorId: payload.evaluatorId,
    evaluatedId,
    rating: payload.rating,
    comment: payload.comment,
    type,
  })
  const e = res.data
  return {
    id: e?.id != null ? String(e.id) : '',
    deliveryId: e?.deliveryId != null ? String(e.deliveryId) : deliveryId,
    announcementId: payload.announcementId,
    rating: e?.rating ?? payload.rating,
    comment: e?.comment ?? payload.comment,
    type: e?.type ?? type,
    role: payload.role,
    createdAt: e?.createdAt || new Date().toISOString(),
    evaluatorId: e?.evaluatorId != null ? String(e.evaluatorId) : payload.evaluatorId,
    evaluatedId: e?.evaluatedId != null ? String(e.evaluatedId) : evaluatedId,
  }
}

/** gofp : GET /api/v1/evaluations/person/{personId} (pas par annonce). */
export async function getRatingsForPerson(personId: string): Promise<RatingResponseDTO[]> {
  const res = await apiClient.get(`${EVALUATIONS_URL}/person/${personId}`)
  const arr = Array.isArray(res.data) ? res.data : []
  return arr.map((e: any) => ({
    id: e.id != null ? String(e.id) : '',
    deliveryId: e.deliveryId != null ? String(e.deliveryId) : undefined,
    rating: e.rating,
    comment: e.comment,
    type: e.type,
    createdAt: e.createdAt || '',
    evaluatorId: e.evaluatorId != null ? String(e.evaluatorId) : undefined,
    evaluatedId: e.evaluatedId != null ? String(e.evaluatedId) : undefined,
  }))
}

/** @deprecated Préférer getRatingsForPerson — gofp n'indexe pas par announcementId. */
export async function getRatings(announcementId: string): Promise<RatingResponseDTO[]> {
  try {
    const deliveryRes = await apiClient.get(`${DELIVERIES_URL}/announcement/${announcementId}`)
    const freelancerId = deliveryRes.data?.freelancerId
    if (!freelancerId) return []
    return getRatingsForPerson(String(freelancerId))
  } catch {
    return []
  }
}

export async function getDeliveryByAnnouncementId(announcementId: string) {
  const res = await apiClient.get(`${DELIVERIES_URL}/announcement/${announcementId}`)
  return res.data
}

export async function cancelDelivery(deliveryId: string) {
  const res = await apiClient.patch(`${DELIVERIES_URL}/${deliveryId}/cancel`)
  return res.data
}
