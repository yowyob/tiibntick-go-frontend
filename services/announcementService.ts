import apiClient from '@/lib/axios'
import localApi from '@/lib/local-api'
import {
  toCoreAnnouncementPayload,
  toUiPlatform,
  toUiPricingMode,
} from '@/lib/gofp-mapper'

const API_URL = '/api/announcements'
const DELIVERIES_URL = '/api/v1/deliveries'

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
}

export function normalizeAnnouncement(raw: any): AnnouncementResponseDTO {
  if (!raw) return raw
  const assignedId = raw.assignedFreelancerId ?? raw.assignedDeliveryPersonId
  const pricingMode = toUiPricingMode(raw.pricingMode)
  const platform = toUiPlatform(raw.pricingMode, raw.platform)
  return {
    ...raw,
    id: raw.id != null ? String(raw.id) : raw.id,
    clientId: raw.clientId != null ? String(raw.clientId) : raw.clientId,
    platform,
    pricingMode,
    signatureUrl: raw.signatureUrl ?? null,
    deliveryId: raw.deliveryId != null ? String(raw.deliveryId) : undefined,
    trackingCode: raw.trackingCode ?? undefined,
    confirmationCode: raw.confirmationCode ?? null,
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

export const getAnnouncementByClientId = async (clientId: string): Promise<AnnouncementResponseDTO[]> => {
  if (!clientId) return []
  const response = await apiClient.get(`${API_URL}/client/${clientId}`)
  return normalizeList(response.data)
}

export const deleteAnnouncement = async (id: string): Promise<void> => {
  await apiClient.delete(`${API_URL}/${id}`)
}

export interface AnnouncementCreationPayload {
  clientId: string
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
}

export const createAnnouncement = async (
  payload: AnnouncementCreationPayload,
): Promise<AnnouncementResponseDTO> => {
  const body = toCoreAnnouncementPayload(payload as unknown as Record<string, unknown>)
  const response = await apiClient.post(API_URL, body)
  return normalizeAnnouncement(response.data)
}

/** Core : no-op documenté — create publie déjà. */
export const publishAnnouncement = async (id: string): Promise<AnnouncementResponseDTO> => {
  return getAnnouncementById(id)
}

export const updateAnnouncement = async (
  id: string,
  payload: Partial<AnnouncementCreationPayload>,
): Promise<AnnouncementResponseDTO> => {
  const body = toCoreAnnouncementPayload(payload as unknown as Record<string, unknown>)
  const response = await apiClient.put(`${API_URL}/${id}`, body)
  return normalizeAnnouncement(response.data)
}

export const updateDeliveryStatus = async (
  announcementId: string,
  deliveryStatus: 'PENDING' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED',
  opts?: { confirmationCode?: string; relayPointId?: string; clientId?: string },
): Promise<AnnouncementResponseDTO> => {
  const announcement = await getAnnouncementById(announcementId)
  let deliveryId = announcement.deliveryId
  if (!deliveryId) {
    const deliveryRes = await apiClient.get(`${DELIVERIES_URL}/announcement/${announcementId}`)
    deliveryId = deliveryRes.data?.id != null ? String(deliveryRes.data.id) : undefined
  }
  if (!deliveryId) throw new Error('Aucune livraison Core liée à cette annonce')
  await apiClient.patch(`${DELIVERIES_URL}/${deliveryId}/status`, {
    status: deliveryStatus,
    confirmationCode: opts?.confirmationCode,
    relayPointId: opts?.relayPointId,
    clientId: opts?.clientId,
  })
  return getAnnouncementById(announcementId)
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
    totalDeliveries: s.totalDeliveries,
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
    message: 'Offre envoyée',
    proposedAmount: payload.proposedAmount ?? null,
  }
}

export interface ChatMessageDTO {
  id: string
  announcementId: string
  senderId: string
  content: string
  createdAt: string
  sender: { id: string; firstName: string; lastName: string; userType: string }
}

/** Chat : ADR-021 — BFF Prisma jusqu'à adapter INegotiationChatPort. */
export const getChatMessages = async (announcementId: string): Promise<ChatMessageDTO[]> => {
  const response = await localApi.get(`${API_URL}/${announcementId}/chat`)
  return Array.isArray(response.data) ? response.data : []
}

export const sendChatMessage = async (
  announcementId: string,
  senderId: string,
  content: string,
  deliveryPersonId?: string,
): Promise<ChatMessageDTO> => {
  const response = await localApi.post(`${API_URL}/${announcementId}/chat`, {
    senderId,
    content,
    deliveryPersonId,
  })
  return response.data
}
