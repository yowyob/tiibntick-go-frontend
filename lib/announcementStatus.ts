import type { AnnouncementResponseDTO } from '@/services/announcementService'

/**
 * Annonce encore ouverte aux réponses : le Core la passe de PUBLISHED à IN_NEGOTIATION dès la première offre reçue,
 * elle reste donc ouverte aux autres livreurs et visible chez le client.
 */
export function isOpenAnnouncement(status?: string | null): boolean {
  return status === 'PUBLISHED' || status === 'IN_NEGOTIATION'
}

/** Où en est ma réponse (livreur) : décidé à partir de ma réponse et de l'état de l'annonce. */
export type OfferState = 'waiting' | 'accepted' | 'lost' | 'rejected' | 'withdrawn' | 'cancelled' | 'done'

/**
 * @param a annonce de la liste « celles auxquelles j'ai répondu » (le Core y joint `myResponse`)
 * @param myIds identifiants du livreur (profil et acteur) pour reconnaître l'affectation
 */
export function offerState(a: AnnouncementResponseDTO, myIds: Array<string | undefined>): OfferState {
  const mine = a.myResponse?.status
  const assignedToMe = !!a.assignedDeliveryPersonId && myIds.some((id) => id && id === a.assignedDeliveryPersonId)
  if (a.status === 'CANCELLED') return 'cancelled'
  if (a.status === 'COMPLETED') return assignedToMe || mine === 'ACCEPTED' ? 'done' : 'lost'
  if (a.status === 'ASSIGNED') return assignedToMe || mine === 'ACCEPTED' ? 'accepted' : 'lost'
  if (mine === 'ACCEPTED') return 'accepted'
  if (mine === 'REJECTED') return 'rejected'
  if (mine === 'CANCELLED') return 'withdrawn'
  return 'waiting'
}
