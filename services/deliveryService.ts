import { translate } from '@/lib/i18n/global'
import { PARCEL_ONLY_STATUSES, canonicalStatus } from '@/lib/deliveryStatus'
import apiClient from '@/lib/axios'
import { getAnnouncementById } from '@/services/announcementService'
import { getDeliveryPerson } from '@/services/deliveryPersonService'
import { coreInstantToIso } from '@/lib/coreDates'

const DELIVERIES_URL = '/api/v1/deliveries'
const EVALUATIONS_URL = '/api/v1/evaluations'

/** `PENDING` = livraison créée, sans livreur affecté (CREATED côté Core). Les autres sont ceux du Core. */
export type DeliveryStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'AT_RELAY_HUB'
  | 'AT_RELAY_POINT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERY_ATTEMPT_FAILED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'FAILED'
  | 'INCIDENT_REPORTED'
  | 'PAUSED_BY_INCIDENT'
  | 'INCIDENT_HANDOVER'
  | 'TIMED_OUT'
  | 'SLA_BREACHED'
  // états du colis, publiés par le flux de suivi par code
  | 'DELIVERY_FAILED'
  | 'UNDER_DISPUTE'
  | 'RETURN_REQUESTED'
  | 'RETURN_IN_TRANSIT'
  | 'RETURNED'
  | 'LOST'
  | 'DAMAGED'

/** Forme UI historique du suivi (page /delivery/[id]/tracking). */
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

export function normalizeStatus(status: unknown): DeliveryStatus {
  const s = canonicalStatus(status) || 'PENDING'
  const known: DeliveryStatus[] = [
    'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'AT_RELAY_HUB', 'OUT_FOR_DELIVERY', 'DELIVERY_ATTEMPT_FAILED',
    'DELIVERED', 'CANCELLED', 'FAILED', 'INCIDENT_REPORTED', 'PAUSED_BY_INCIDENT', 'INCIDENT_HANDOVER',
    'TIMED_OUT', 'SLA_BREACHED', ...PARCEL_ONLY_STATUSES,
  ]
  if ((known as string[]).includes(s)) return s as DeliveryStatus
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
  // Avant qu'un livreur prenne le colis, il n'existe pas de livraison : le Core répond 400/404 « Delivery not found ».
  // Ce n'est pas une panne : on affiche l'annonce en attente de livreur (statut PENDING) au lieu d'une erreur.
  let t: any = {}
  let noDeliveryYet: unknown = null
  try {
    t = (await apiClient.get(`${DELIVERIES_URL}/tracking/announcement/${announcementId}`)).data || {}
  } catch (err: any) {
    const status = err?.response?.status
    if (status !== 400 && status !== 404) throw err
    noDeliveryYet = err
  }

  let announcement: Awaited<ReturnType<typeof getAnnouncementById>> | null = null
  let livreur: any = null
  try {
    announcement = await getAnnouncementById(announcementId)
  } catch {
    /* tracking seul suffit pour la carte */
  }
  // Ni livraison ni annonce lisible : la ressource n'existe vraiment pas, l'erreur d'origine est remontée.
  if (noDeliveryYet && !announcement) throw noDeliveryYet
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
      designation: packet?.designation || announcement?.title || translate('expedition.formulairecolisexpedition.colis'),
      poids: packet?.weight != null ? `${packet.weight} kg` : undefined,
      dimensions:
        packet?.length != null
          ? `${packet.length}×${packet.width}×${packet.height ?? packet.thickness ?? '?'} cm`
          : undefined,
      photoPacket: packet?.photoPacket,
    },
    livreur: {
      id: freelancerId || '',
      prenom: livreur?.firstName || announcement?.assignedDeliveryPersonFirstName || translate('admin.livreur'),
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

/** Un état pris par la livraison et ce qui était vrai à ce moment (D-418). */
export interface DeliveryStateStep {
  id: string
  from?: string | null
  status: DeliveryStatus
  at?: string
  courierId?: string | null
  attempts?: number | null
  relayHubId?: string | null
  reason?: string | null
  late?: boolean
  estimatedAt?: string | null
  amount?: number | null
  currency?: string | null
  proof?: { photoUrl?: string | null; signatureUrl?: string | null; latitude?: number | null; longitude?: number | null; capturedAt?: string | null } | null
}

/**
 * La chaîne des états de la livraison d'une annonce : GET /api/v1/deliveries/tracking/announcement/{id}/history.
 * Vide tant que la livraison n'existe pas (404) ou qu'elle date d'avant le journal des états.
 */
export async function getDeliveryHistory(announcementId: string): Promise<DeliveryStateStep[]> {
  try {
    const data = (await apiClient.get(`${DELIVERIES_URL}/tracking/announcement/${announcementId}/history`)).data
    const steps: any[] = Array.isArray(data?.steps) ? data.steps : []
    return steps.map((s) => ({
      ...s,
      status: normalizeStatus(s.status),
      at: coreInstantToIso(s.at),
      estimatedAt: coreInstantToIso(s.estimatedAt),
      proof: s.proof ? { ...s.proof, capturedAt: coreInstantToIso(s.proof.capturedAt) } : null,
    }))
  } catch (err: any) {
    if (err?.response?.status === 404) return []
    throw err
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
    throw new Error(translate('services.livraisonservice.evaluatorid_requis_pour_soumettre_une'))
  }
  if (!deliveryId || !evaluatedId) {
    throw new Error(translate('services.livraisonservice.impossible_de_resoudre_deliveryid_evaluatedid'))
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

/**
 * Message lisible quand le Core refuse une évaluation : 409 = déjà notée (une note par livraison et par évaluateur),
 * 403 = évaluateur autre que l'appelant ou permission `rating:create` absente, 400 = données refusées.
 * `null` pour toute autre erreur : l'appelant garde son message habituel.
 */
export function ratingErrorMessage(err: unknown): string | null {
  const status = (err as { response?: { status?: number } } | null)?.response?.status
  if (status === 409) return translate('services.livraisonservice.rating_already_done')
  if (status === 403) return translate('services.livraisonservice.rating_forbidden')
  if (status === 400) return translate('services.livraisonservice.rating_refused')
  return null
}
