import { translate } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'
import {
  toCoreAnnouncementPayload,
  toUiPlatform,
  toUiPricingMode,
} from '@/lib/gofp-mapper'

const API_URL = '/api/announcements'

export type AnnouncementPlatform = 'GO' | 'FREELANCER'
export type PricingMode = 'FIXED' | 'QUOTE'

export interface AnnouncementResponseDTO {
  id: string
  clientId: string
  title: string
  description: string
  status: string
  platform: AnnouncementPlatform
  pricingMode: PricingMode
  deliveryStatus?: string
  createdAt: string
  updatedAt: string
  recipientFirstName: string
  recipientLastName: string
  recipientEmail: string
  recipientPhone: string
  shipperFirstName: string
  shipperLastName: string
  shipperEmail: string
  shipperPhone: string
  amount: number | null
  signatureUrl?: string | null
  pickupAddress: {
    street: string
    city: string
    district: string
    country: string
    description: string
    type: string
    latitude?: number
    longitude?: number
  }
  deliveryAddress: {
    street: string
    city: string
    district: string
    country: string
    description: string
    type: string
    latitude?: number
    longitude?: number
    /** Adresse telle que le Core l'a envoyée (renvoyée à l'identique lors d'une mise à jour). */
    _core?: unknown
  }
  packet: {
    width: number
    length: number
    fragile: boolean
    description: string
    photoPacket: string
    isPerishable: boolean
    thickness: number
    designation: string
    weight?: number
    height?: number
    /** Valeur déclarée (devise de la plateforme) ; facultative. */
    declaredValue?: number
  }
  distance?: number
  duration?: number
  transportMethod?: string
  paymentMethod?: string
  assignedDeliveryPersonId?: string
  assignedDeliveryPersonFirstName?: string
  assignedDeliveryPersonLastName?: string
  assignedDeliveryPersonEmail?: string
  assignedDeliveryPersonPhone?: string
  subscriptionStatus?: string
  proposedAmount?: number | null
  finalAmount?: number | null
  deliveryId?: string
  trackingCode?: string
  confirmationCode?: string | null
  /** Relais choisi par l'expéditeur comme destination (id du profil relais ou du hub). */
  destinationRelayPointId?: string
  /** Type de véhicule exigé par l'expéditeur (ex. MOTORBIKE, CAR…). */
  requiredVehicleType?: string
  /** Prix de la logistique (grille TiiBnTick) quand le mode est « prix fixe ». */
  logisticsPrice?: number | null
  /** Ma propre réponse (livreur), seulement dans la liste des annonces auxquelles j'ai répondu. */
  myResponse?: { id?: string; proposedPrice?: number | null; currency?: string; status?: 'SENT' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'; respondedAt?: string | number }
}

/**
 * Le Core répond `AddressDTO = { id, type, address: { street, landmark, quarter, city, region, country, coordinates } }`.
 * L'interface lit une adresse à plat ; on accepte aussi une adresse déjà à plat (anciennes réponses, tests).
 */
/** Valeurs par défaut que le Core met quand le repère ou le quartier manque : ce n'est pas un lieu, l'écran ne doit pas l'afficher. */
const CORE_PLACEHOLDERS = new Set(['unknown', 'pickup', 'delivery'])
const real = (v: unknown): string => (typeof v === 'string' && !CORE_PLACEHOLDERS.has(v.trim().toLowerCase()) ? v : '')

export function flattenAddress(raw: any): AnnouncementResponseDTO['pickupAddress'] {
  if (!raw) return raw
  const a = raw.address && typeof raw.address === 'object' ? raw.address : raw
  const c = a.coordinates ?? {}
  return {
    street: real(a.street) || real(a.landmark),
    city: a.city ?? '',
    district: real(a.district) || real(a.quarter) || real(a.region),
    country: a.country ?? '',
    description: real(raw.description) || real(a.landmark),
    type: raw.type ?? a.type ?? '',
    latitude: a.latitude ?? c.latitude ?? undefined,
    longitude: a.longitude ?? c.longitude ?? undefined,
    ...(raw.address && typeof raw.address === 'object' ? { _core: raw } : {}),
  }
}

/**
 * Adresse au format que le Core LIT (`{ type, address: { street, quarter, city, … coordinates } }`). Une adresse à plat
 * (celle de l'interface) fait refuser la mise à jour : « Unrecognized field "street" ». Quand l'adresse vient du Core
 * on la renvoie telle quelle (rien n'est perdu : région, repère…) ; sinon on la reconstruit.
 */
export function toCoreAddress(addr: any): Record<string, unknown> | undefined {
  if (!addr) return undefined
  if (addr._core && typeof addr._core === 'object') return addr._core as Record<string, unknown>
  if (addr.address && typeof addr.address === 'object') return addr
  const hasCoords = Number.isFinite(addr.latitude) && Number.isFinite(addr.longitude)
  return {
    type: addr.type || undefined,
    address: {
      street: addr.street || undefined,
      landmark: addr.description || undefined,
      quarter: addr.district || undefined,
      city: addr.city || undefined,
      country: addr.country || undefined,
      ...(hasCoords ? { coordinates: { latitude: addr.latitude, longitude: addr.longitude } } : {}),
    },
  }
}

export function normalizeAnnouncement(raw: any): AnnouncementResponseDTO {
  if (!raw) return raw
  const assignedId = raw.assignedFreelancerId ?? raw.assignedDeliveryPersonId
  const pricingMode = toUiPricingMode(raw.pricingMode)
  const platform = toUiPlatform(raw.pricingMode, raw.platform)
  return {
    ...raw,
    pickupAddress: flattenAddress(raw.pickupAddress),
    deliveryAddress: flattenAddress(raw.deliveryAddress),
    id: raw.id != null ? String(raw.id) : raw.id,
    clientId: raw.clientId != null ? String(raw.clientId) : raw.clientId,
    platform,
    pricingMode,
    signatureUrl: raw.signatureUrl ?? null,
    deliveryId: raw.deliveryId != null ? String(raw.deliveryId) : undefined,
    trackingCode: raw.trackingCode ?? undefined,
    confirmationCode: raw.confirmationCode ?? null,
    destinationRelayPointId: raw.destinationRelayPointId != null ? String(raw.destinationRelayPointId) : undefined,
    requiredVehicleType: raw.requiredVehicleType ?? undefined,
    logisticsPrice: raw.logisticsPrice ?? null,
    assignedDeliveryPersonId: assignedId != null ? String(assignedId) : undefined,
    assignedDeliveryPersonFirstName:
      raw.assignedFreelancerFirstName ?? raw.assignedDeliveryPersonFirstName,
    assignedDeliveryPersonLastName:
      raw.assignedFreelancerLastName ?? raw.assignedDeliveryPersonLastName,
    assignedDeliveryPersonEmail:
      raw.assignedFreelancerEmail ?? raw.assignedDeliveryPersonEmail,
    assignedDeliveryPersonPhone:
      raw.assignedFreelancerPhone ?? raw.assignedDeliveryPersonPhone,
  }
}

function normalizeList(data: unknown): AnnouncementResponseDTO[] {
  return (Array.isArray(data) ? data : []).map(normalizeAnnouncement)
}

export const getAnnouncementById = async (id: string): Promise<AnnouncementResponseDTO> => {
  const response = await apiClient.get(`${API_URL}/${id}`)
  return normalizeAnnouncement(response.data)
}

/**
 * Annonces du client connecté. Le Core lit l'identité dans le jeton (`/mine`) : l'identifiant du profil client n'est pas
 * celui du compte, et `/client/{id}` refuse (403) tout identifiant autre que celui du compte.
 */
export const getAnnouncementByClientId = async (clientId: string): Promise<AnnouncementResponseDTO[]> => {
  if (!clientId) return []
  const response = await apiClient.get(`${API_URL}/mine`)
  return normalizeList(response.data)
}

export const deleteAnnouncement = async (id: string): Promise<void> => {
  await apiClient.delete(`${API_URL}/${id}`)
}

export interface AnnouncementCreationPayload {
  /** Laisser vide : le Core prend l'utilisateur du jeton. L'identifiant de profil client est refusé (403). */
  clientId?: string
  title: string
  description?: string
  recipientFirstName: string
  recipientLastName: string
  recipientEmail: string
  recipientPhone: string
  shipperFirstName: string
  shipperLastName: string
  shipperEmail: string
  shipperPhone: string
  amount?: number | null
  signatureUrl?: string | null
  platform?: AnnouncementPlatform
  pricingMode?: PricingMode
  autoPublish?: boolean
  pickupAddress: Record<string, unknown>
  deliveryAddress: Record<string, unknown>
  packet: Record<string, unknown>
  distance?: number
  duration?: number
  transportMethod?: string
  paymentMethod?: string
  /** Type de véhicule exigé (moto, tricycle, taxi, camion, bus ou nom du Core) ; absent = peu importe. */
  requiredVehicleType?: string
  /** Relais choisi par l'expéditeur : le livreur y dépose le colis (id de profil ou id Core). */
  destinationRelayPointId?: string
}

export const createAnnouncement = async (
  payload: AnnouncementCreationPayload,
): Promise<AnnouncementResponseDTO> => {
  const body = toCoreAnnouncementPayload(payload as unknown as Record<string, unknown>)
  const response = await apiClient.post(API_URL, body)
  return normalizeAnnouncement(response.data)
}

/** Prix de la grille TiiBnTick pour une annonce « prix fixe » (GET /api/announcements/{id}/platform-price). */
export interface PlatformPrice {
  announcementId?: string
  vehicleType?: string
  vehicleCategory?: string
  totalPrice?: number
  currency?: string
  breakdown?: string
}

export const getPlatformPrice = async (id: string): Promise<PlatformPrice | null> => {
  try {
    const response = await apiClient.get(`${API_URL}/${id}/platform-price`)
    return response.data && typeof response.data === 'object' ? (response.data as PlatformPrice) : null
  } catch {
    // Pas encore de prix (aucun véhicule exigé, grille absente…) : l'écran n'affiche simplement pas de prix.
    return null
  }
}

/** Core : no-op documenté — create publie déjà. */
export const publishAnnouncement = async (id: string): Promise<AnnouncementResponseDTO> => {
  return getAnnouncementById(id)
}

const PACKET_FIELDS = ['weight', 'width', 'height', 'length', 'fragile', 'description', 'photoPacket', 'isPerishable', 'thickness', 'designation', 'declaredValue'] as const

export const updateAnnouncement = async (
  id: string,
  payload: Partial<AnnouncementCreationPayload>,
): Promise<AnnouncementResponseDTO> => {
  const body = toCoreAnnouncementPayload(payload as unknown as Record<string, unknown>)
  const raw = payload as Record<string, any>
  if (raw.pickupAddress) body.pickupAddress = toCoreAddress(raw.pickupAddress)
  if (raw.deliveryAddress) body.deliveryAddress = toCoreAddress(raw.deliveryAddress)
  // Le Core refuse tout champ qu'il ne connaît pas : le colis relu de sa réponse est réduit à ce qu'il accepte.
  if (raw.packet && typeof raw.packet === 'object') {
    const keep: Record<string, unknown> = {}
    for (const k of PACKET_FIELDS) if (raw.packet[k] !== undefined && raw.packet[k] !== null) keep[k] = raw.packet[k]
    body.packet = keep
  }
  const response = await apiClient.put(`${API_URL}/${id}`, body)
  return normalizeAnnouncement(response.data)
}

export interface SubscriptionResponseDTO {
  subscriptionId: string
  deliveryPersonId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  rating: number | null
  totalDeliveries?: number
  status: string
  proposedAmount: number | null
  currency?: string
  message?: string
  finalAmount: number | null
  createdAt: string
  /** Fiche du livreur (Core) : véhicule, livraisons effectuées, badge de confiance. */
  vehicleType?: string
  vehiclePlate?: string
  vehiclePhotoUrls?: string[]
  badge?: string
}

function normalizeSubscription(s: any): SubscriptionResponseDTO {
  const freelancerId = s.freelancerId ?? s.deliveryPersonId
  return {
    subscriptionId: String(s.subscriptionId ?? s.id ?? ''),
    deliveryPersonId: freelancerId != null ? String(freelancerId) : '',
    firstName: s.firstName ?? '',
    lastName: s.lastName ?? '',
    email: s.email ?? '',
    phone: s.phone ?? '',
    rating: s.rating ?? null,
    totalDeliveries: s.totalDeliveries ?? s.deliveredCount ?? undefined,
    vehicleType: s.vehicleType ?? undefined,
    vehiclePlate: s.vehiclePlate ?? undefined,
    vehiclePhotoUrls: Array.isArray(s.vehiclePhotoUrls) ? s.vehiclePhotoUrls.map(String) : undefined,
    badge: s.badge ?? undefined,
    status: s.status ?? '',
    proposedAmount:
      s.proposedAmount != null
        ? Number(s.proposedAmount)
        : s.proposedPrice != null
          ? Number(s.proposedPrice)
          : null,
    currency: s.currency ?? s.proposedCurrency ?? 'XAF',
    message: s.message ?? s.note ?? '',
    finalAmount: s.finalAmount != null ? Number(s.finalAmount) : null,
    createdAt: s.createdAt ?? '',
  }
}

export const getSubscriptions = async (announcementId: string): Promise<SubscriptionResponseDTO[]> => {
  const response = await apiClient.get(`${API_URL}/${announcementId}/subscriptions`)
  return (Array.isArray(response.data) ? response.data : []).map(normalizeSubscription)
}

export const assignDeliveryPerson = async (
  announcementId: string,
  deliveryPersonId: string,
  _finalAmount?: number,
  clientId?: string,
): Promise<AnnouncementResponseDTO> => {
  const response = await apiClient.post(`${API_URL}/${announcementId}/assign`, {
    freelancerId: deliveryPersonId,
    clientId: clientId || undefined,
  })
  return normalizeAnnouncement(response.data?.body ?? response.data)
}

export const getPublishedAnnouncements = async (
  platform?: AnnouncementPlatform,
): Promise<AnnouncementResponseDTO[]> => {
  const response = await apiClient.get(API_URL)
  const list = normalizeList(response.data)
  if (!platform) return list.filter((a) => a.status === 'PUBLISHED' || a.status === 'IN_NEGOTIATION')
  return list.filter(
    (a) =>
      a.platform === platform &&
      (a.status === 'PUBLISHED' || a.status === 'IN_NEGOTIATION' || a.status === 'ASSIGNED'),
  )
}

export const getDeliveryPersonSubscriptions = async (
  deliveryPersonId: string,
): Promise<AnnouncementResponseDTO[]> => {
  const response = await apiClient.get(`${API_URL}/subscriptions/freelancer/${deliveryPersonId}`)
  return normalizeList(response.data)
}

export interface SubscribePayload {
  deliveryPersonId: string
  proposedAmount?: number
  message?: string
}

export const subscribeToAnnouncement = async (
  announcementId: string,
  payload: SubscribePayload,
): Promise<{ success: boolean; message: string; proposedAmount?: number | null }> => {
  await apiClient.post(`${API_URL}/${announcementId}/respond`, {
    freelancerId: payload.deliveryPersonId,
    proposedPrice: payload.proposedAmount,
    note: payload.message,
    proposedCurrency: 'XAF',
  })
  return {
    success: true,
    message: translate('freelancer.offre_envoyee'),
    proposedAmount: payload.proposedAmount ?? null,
  }
}

