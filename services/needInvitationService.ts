import apiClient from '@/lib/axios'
import { type DeliveryNeed, normalizeNeed } from '@/services/deliveryNeedService'

/**
 * Invitations (Core gofp) : le client propose son besoin Go à un livreur, qui l'accepte ou le refuse dans les
 * 10 minutes (au-delà, l'invitation expire).
 *   GET  /api/v1/gofp/invitations/mine            livreur : ses invitations
 *   POST /api/v1/gofp/invitations/{id}/accept     livreur : accepte (le Core l'élit)
 *   POST /api/v1/gofp/invitations/{id}/decline    livreur : refuse, motif optionnel
 *   POST /api/delivery-needs/{id}/invite          client : invite un livreur
 */
export interface NeedInvitation {
  id: string
  deliveryNeedId: string
  freelancerId?: string
  status: string
  expiresAt?: string
  remainingSeconds: number
  estimatedPrice?: number
  freelancerName?: string
  declineReason?: string
  need?: DeliveryNeed
}

export const isOpen = (i: NeedInvitation): boolean => i.status === 'PENDING' && i.remainingSeconds > 0

export function toInvitation(d: any): NeedInvitation {
  return {
    id: String(d?.id ?? ''),
    deliveryNeedId: String(d?.deliveryNeedId ?? ''),
    freelancerId: d?.freelancerId ? String(d.freelancerId) : undefined,
    status: String(d?.status ?? 'PENDING').toUpperCase(),
    expiresAt: d?.expiresAt ?? undefined,
    remainingSeconds: Math.max(0, Number(d?.remainingSeconds ?? 0)),
    estimatedPrice: d?.estimatedPrice != null ? Number(d.estimatedPrice) : undefined,
    freelancerName: d?.freelancerName ?? undefined,
    declineReason: d?.declineReason ?? undefined,
    need: d?.need ? normalizeNeed(d.need) : undefined,
  }
}

export async function listMyInvitations(): Promise<NeedInvitation[]> {
  const res = await apiClient.get('/api/v1/gofp/invitations/mine')
  return (Array.isArray(res.data) ? res.data : []).map(toInvitation)
}

export async function acceptInvitation(id: string): Promise<DeliveryNeed> {
  return normalizeNeed((await apiClient.post(`/api/v1/gofp/invitations/${id}/accept`)).data)
}

export async function declineInvitation(id: string, reason?: string): Promise<NeedInvitation> {
  const res = await apiClient.post(`/api/v1/gofp/invitations/${id}/decline`, reason?.trim() ? { reason: reason.trim() } : {})
  return toInvitation(res.data)
}

export async function inviteCourier(needId: string, freelancerId: string): Promise<NeedInvitation> {
  return toInvitation((await apiClient.post(`/api/delivery-needs/${needId}/invite`, { freelancerId })).data)
}
