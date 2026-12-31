import type { AnnouncementResponseDTO } from '@/services/announcementService'
import type { SupportMission } from '@/components/support/SupportHub'

const platformOf = (a: Pick<AnnouncementResponseDTO, 'platform' | 'pricingMode'>): 'GO' | 'FREELANCER' =>
  a.platform === 'GO' || a.platform === 'FREELANCER' ? a.platform : a.pricingMode === 'QUOTE' ? 'FREELANCER' : 'GO'

/** Un incident ou un litige n'existe qu'une fois le livreur choisi : avant, l'annonce n'a pas de livraison (décision D-408). */
export const hasDelivery = (a: { deliveryId?: string | null }): boolean => !!a.deliveryId

/** Livraisons qu'un livreur peut signaler : celles qu'on lui a confiées. */
export function missionsForCourier(accepted: AnnouncementResponseDTO[]): SupportMission[] {
  // Le Core rattache un incident ou un litige à la LIVRAISON (deliveryId), pas à l'annonce.
  return accepted.map((a) => ({ id: a.deliveryId ?? a.id, label: a.title, platform: platformOf(a), trackingCode: a.trackingCode }))
}

/** Livraisons qu'un client peut contester : celles qui ont un livreur (la contrepartie du litige). */
export function missionsForClient(mine: AnnouncementResponseDTO[]): SupportMission[] {
  return mine
    .filter((a) => !!a.assignedDeliveryPersonId)
    .map((a) => ({ id: a.deliveryId ?? a.id, label: a.title, platform: platformOf(a), trackingCode: a.trackingCode, counterpartId: a.assignedDeliveryPersonId }))
}
