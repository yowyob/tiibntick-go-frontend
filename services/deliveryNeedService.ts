import apiClient from '@/lib/axios'

/**
 * Besoin de livraison Go (Core gofp) : le client décrit son envoi, le Core le publie comme annonce visible des
 * livreurs proches et fixe le prix avec la grille de la plateforme par type de véhicule.
 *   POST /api/delivery-needs                    crée le besoin (et son annonce)
 *   GET  /api/delivery-needs/user/{userId}      besoins de l'utilisateur
 *   GET  /api/delivery-needs/{id}/handover-codes   codes de remise, lisibles par le propriétaire seulement
 */
const BASE = '/api/delivery-needs'

export interface DeliveryNeedInput {
  title: string
  description?: string
  signatureUrl?: string | null
  paymentMethod?: string
  /** Types de véhicule cochés ; un seul est transmis (exigence), plusieurs = pas d'exigence. */
  transportMethods?: string[]
  distanceKm?: number
  durationMinutes?: number
  /** Relais choisi par l'expéditeur comme destination (le colis y sera déposé). */
  targetRelayPointId?: string
  requestedStorageDays?: number
  sender: { firstName?: string; lastName?: string; phone?: string }
  recipient: { firstName?: string; lastName?: string; phone?: string }
  /** `AddressDTO` du Core : `{ type, address: { street, city, … } }` (voir `toAddressDTO`). */
  pickupAddress: Record<string, unknown>
  deliveryAddress: Record<string, unknown>
  packet: Record<string, unknown>
}

export interface DeliveryNeed {
  id: string
  userId?: string
  title?: string
  status: string
  outcome?: string
  announcementId?: string
  deliveryId?: string
  assignedFreelancerId?: string
  assignedCourierName?: string
  agreedPrice?: number
  requiredVehicleType?: string
  targetRelayPointId?: string
}

export interface HandoverCodes {
  /** Code à donner au livreur quand il prend le colis (absent une fois le colis enlevé). */
  pickupCode?: string
  /** Code à transmettre au destinataire, qui le donne au livreur à la remise. */
  deliveryCode?: string
  deliveryStatus?: string
}

/** Catégorie de véhicule du Core (`VehicleCategory`) : moto regroupe MOTORBIKE, SCOOTER et BIKE, camion TRUCK et VAN. */
const CATEGORY: Record<string, string> = {
  MOTORBIKE: 'moto', SCOOTER: 'moto', BIKE: 'moto', MOTO: 'moto',
  TRICYCLE: 'tricycle',
  CAR: 'taxi', TAXI: 'taxi',
  TRUCK: 'camion', VAN: 'camion', CAMION: 'camion',
  BUS: 'bus',
}

/**
 * Le Core accepte un seul type exigé. Les cases cochées d'une même catégorie (ex. moto et vélo) forment une exigence ;
 * des catégories différentes veulent dire « peu importe ».
 */
export function requiredVehicleFrom(methods?: string[] | string | null): string | undefined {
  const list = (Array.isArray(methods) ? methods : String(methods ?? '').split(','))
    .map((m) => m.trim().toUpperCase())
    .filter(Boolean)
  if (list.length === 0) return undefined
  const categories = new Set(list.map((m) => CATEGORY[m] ?? m))
  return categories.size === 1 ? list[0] : undefined
}

export function toNeedPayload(input: DeliveryNeedInput): Record<string, unknown> {
  const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined)
  return {
    title: input.title,
    description: clean(input.description),
    signatureUrl: input.signatureUrl || undefined,
    paymentMethod: input.paymentMethod,
    transportMethod: (input.transportMethods ?? []).join(',') || undefined,
    requiredVehicleType: requiredVehicleFrom(input.transportMethods),
    distance: input.distanceKm,
    duration: input.durationMinutes != null ? Math.round(input.durationMinutes) : undefined,
    targetRelayPointId: input.targetRelayPointId || undefined,
    requestedStorageDays: input.targetRelayPointId ? input.requestedStorageDays : undefined,
    senderFirstName: clean(input.sender.firstName),
    senderLastName: clean(input.sender.lastName),
    senderPhone: clean(input.sender.phone),
    recipientFirstName: clean(input.recipient.firstName),
    recipientLastName: clean(input.recipient.lastName),
    recipientPhone: clean(input.recipient.phone),
    pickupAddress: input.pickupAddress,
    deliveryAddress: input.deliveryAddress,
    packet: input.packet,
  }
}

export function normalizeNeed(d: any): DeliveryNeed {
  const id = (v: unknown) => (v == null || v === '' ? undefined : String(v))
  return {
    id: String(d?.id ?? ''),
    userId: id(d?.userId),
    title: d?.title ?? undefined,
    status: String(d?.status ?? 'PENDING'),
    outcome: d?.outcome ?? undefined,
    announcementId: id(d?.announcementId),
    deliveryId: id(d?.deliveryId),
    assignedFreelancerId: id(d?.assignedFreelancerId),
    assignedCourierName: d?.assignedCourierName ?? undefined,
    agreedPrice: d?.agreedPrice != null ? Number(d.agreedPrice) : undefined,
    requiredVehicleType: d?.requiredVehicleType ?? undefined,
    targetRelayPointId: id(d?.targetRelayPointId),
  }
}

export async function createDeliveryNeed(input: DeliveryNeedInput): Promise<DeliveryNeed> {
  const res = await apiClient.post(BASE, toNeedPayload(input))
  return normalizeNeed(res.data)
}

export async function listMyNeeds(userId: string): Promise<DeliveryNeed[]> {
  if (!userId) return []
  const res = await apiClient.get(`${BASE}/user/${userId}`)
  return (Array.isArray(res.data) ? res.data : []).map(normalizeNeed)
}

/** Besoin lié à une annonce (la liste du client ne connaît que les annonces). */
export function needForAnnouncement(needs: DeliveryNeed[], announcementId?: string): DeliveryNeed | undefined {
  return announcementId ? needs.find((n) => n.announcementId === announcementId) : undefined
}

/**
 * Codes de remise du besoin. `null` tant qu'aucun livreur n'est élu (409 NO_COURIER_YET) ou si l'appelant n'est pas
 * le propriétaire (403) : l'écran n'affiche alors rien.
 */
export async function getHandoverCodes(needId: string): Promise<HandoverCodes | null> {
  try {
    const res = await apiClient.get(`${BASE}/${needId}/handover-codes`)
    const d = res.data ?? {}
    return { pickupCode: d.pickupCode ?? undefined, deliveryCode: d.deliveryCode ?? undefined, deliveryStatus: d.deliveryStatus ?? undefined }
  } catch (e: any) {
    const s = e?.response?.status
    if (s === 403 || s === 404 || s === 409) return null
    throw e
  }
}
