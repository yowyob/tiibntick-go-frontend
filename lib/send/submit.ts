import { createAnnouncement, getAnnouncementById, type AnnouncementCreationPayload, type PlatformPrice } from '@/services/announcementService'
import { createDeliveryNeed, requiredVehicleFrom } from '@/services/deliveryNeedService'
import { designationFields } from '@/lib/recipient'
import type { SendDraft, SendMode } from './model'
import { contactOf } from './validation'
import { party, parcelTitle, toAddressDTO, toPacket, vehicleCsv, type RouteEstimate } from './payload'

export interface SendResult {
  mode: SendMode
  /** Annonce créée (les deux modes en créent une : le besoin Go la publie). */
  announcementId?: string
  needId?: string
  /** Code de suivi DU COLIS, tel que le Core l'a attribué. Absent = pas encore connu (on ne l'invente jamais). */
  trackingCode?: string
  /** Prix de la grille TiiBnTick (mode Go), quand le Core sait le donner. */
  price?: PlatformPrice | null
}

/** Erreur métier avant tout envoi (profil client manquant…) : le code sert de clé de traduction. */
export class SendBlocked extends Error {
  constructor(public code: 'no_client_profile' | 'no_mode') {
    super(code)
  }
}

/**
 * Prix de l'annonce Go : le Core la publie à prix fixe (grille TiiBnTick, D-399), le montant est celui de l'annonce.
 * `platform-price` est réservé au livreur (indication par véhicule) : un client y reçoit un refus.
 */
async function announcedPrice(announcementId: string): Promise<PlatformPrice | null> {
  try {
    const a = await getAnnouncementById(announcementId)
    const amount = Number(a.amount)
    return Number.isFinite(amount) && amount > 0 ? { announcementId, totalPrice: amount, currency: 'XAF' } : null
  } catch {
    return null
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Le code de suivi est celui du colis, connu dès la création de l'annonce (D-136). On le relit tout de même quelques
 * fois si la réponse de création ne l'avait pas encore (annonce créée par le besoin Go, propagation) avant de dire
 * honnêtement « pas encore disponible ».
 */
export async function resolveTrackingCode(
  announcementId: string,
  initial?: string,
  opts: { tries?: number; waitMs?: number; fetchAnnouncement?: typeof getAnnouncementById } = {},
): Promise<string | undefined> {
  if (initial) return initial
  const { tries = 3, waitMs = 800, fetchAnnouncement = getAnnouncementById } = opts
  for (let i = 0; i < tries; i++) {
    try {
      const a = await fetchAnnouncement(announcementId)
      if (a?.trackingCode) return a.trackingCode
    } catch {
      // une lecture ratée ne doit pas faire croire que l'envoi a échoué : il a réussi
    }
    if (i < tries - 1) await sleep(waitMs)
  }
  return undefined
}

/** Envoi du colis : enregistre l'annonce selon le mode choisi. Une écriture n'est JAMAIS rejouée automatiquement. */
export async function submitParcel(draft: SendDraft, ctx: { clientId?: string; route?: RouteEstimate | null; title: string; description: string }): Promise<SendResult> {
  if (!draft.mode) throw new SendBlocked('no_mode')
  if (!ctx.clientId) throw new SendBlocked('no_client_profile')

  const sender = party(draft.sender)
  const recipient = party(draft.recipient)
  const pickupAddress = toAddressDTO(draft.sender.place, 'PRIMARY')
  const deliveryAddress = toAddressDTO(draft.recipient.place, 'SECONDARY')
  const packet = toPacket(draft)
  const vehicles = draft.parcel.vehicles
  const route = ctx.route ?? undefined

  if (draft.mode === 'go') {
    const need = await createDeliveryNeed({
      title: ctx.title,
      description: ctx.description,
      signatureUrl: draft.signature,
      paymentMethod: draft.payment,
      transportMethods: vehicles,
      distanceKm: route?.distanceKm,
      durationMinutes: route?.durationMinutes,
      targetRelayPointId: draft.relayId,
      sender: { firstName: sender.firstName, lastName: sender.lastName, phone: sender.phone },
      recipient: { firstName: recipient.firstName, lastName: recipient.lastName, phone: recipient.phone, email: recipient.email },
      // Mode du destinataire : seuls les champs que ce mode garde partent (le Core refuse un contact mal formé même ignoré).
      recipientFields: designationFields(draft.designation, contactOf(draft.recipient), draft.recipient.place.country),
      pickupAddress,
      deliveryAddress,
      packet,
    })
    const announcementId = need.announcementId
    const trackingCode = announcementId ? await resolveTrackingCode(announcementId) : undefined
    const price = announcementId ? await announcedPrice(announcementId) : null
    return { mode: 'go', needId: need.id, announcementId, trackingCode, price }
  }

  // Pas de clientId : le Core prend l'utilisateur du jeton ; l'identifiant de profil client, lui, est refusé (« An announcement can only be published for yourself »).
  const payload: AnnouncementCreationPayload = {
    title: ctx.title,
    description: ctx.description,
    recipientFirstName: recipient.firstName,
    recipientLastName: recipient.lastName,
    recipientEmail: recipient.email,
    recipientPhone: recipient.phone,
    shipperFirstName: sender.firstName,
    shipperLastName: sender.lastName,
    shipperEmail: sender.email,
    shipperPhone: sender.phone,
    signatureUrl: draft.signature,
    platform: 'FREELANCER',
    pricingMode: 'QUOTE',
    paymentMethod: draft.payment,
    transportMethod: vehicleCsv(vehicles) || undefined,
    requiredVehicleType: requiredVehicleFrom(vehicles),
    destinationRelayPointId: draft.relayId,
    distance: route?.distanceKm,
    duration: route ? Math.round(route.durationMinutes) : undefined,
    pickupAddress,
    deliveryAddress,
    packet,
  }
  const announcement = await createAnnouncement(payload)
  const trackingCode = await resolveTrackingCode(announcement.id, announcement.trackingCode)
  return { mode: 'freelancer', announcementId: announcement.id, trackingCode }
}

export { parcelTitle }
