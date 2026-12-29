import apiClient from '@/lib/axios'
import { INCOMING_PAGE_SIZE, normalizeIncomingPage, type IncomingPage } from '@/lib/incomingParcels'
import {
  normalizeParties,
  normalizeRevealed,
  type HandoverCodeKind,
  type ParcelParties,
  type RevealedCode,
} from '@/lib/parcelCodes'

/**
 * Codes de remise d'un colis (Core, module Go) — le code n'est jamais tapé dans un message ni lu dans une liste :
 *   GET  /api/v1/parcel-codes/incoming?page&size            colis dont je suis le destinataire (jamais de code, seulement son état)
 *   GET  /api/v1/parcel-codes/{parcelId}/parties            identifiant de la livraison et interlocuteurs (id de besoin, de livraison ou de colis)
 *   POST /api/v1/parcel-codes/{parcelId}/send               envoi d'un code (retrait / livraison par le propriétaire)
 *   POST /api/v1/parcel-codes/messages/{messageId}/forward  transfert du code de livraison par le destinataire
 *   GET  /api/v1/parcel-codes/messages/{messageId}          lecture du code d'un message CODE (jamais mise en cache)
 */
export async function getParcelParties(parcelId: string): Promise<ParcelParties> {
  const res = await apiClient.get(`/api/v1/parcel-codes/${parcelId}/parties`, { headers: { 'Cache-Control': 'no-store' } })
  return normalizeParties(res.data)
}

/** Colis à recevoir, une page à la fois (`size` 1..50). Une page peut compter moins de lignes que `size` sans être la dernière : suivre `hasMore`. */
export async function listIncomingParcels(page = 0, size = INCOMING_PAGE_SIZE): Promise<IncomingPage> {
  const res = await apiClient.get('/api/v1/parcel-codes/incoming', { params: { page, size }, headers: { 'Cache-Control': 'no-store' } })
  return normalizeIncomingPage(res.data, { page, size })
}

export interface SentCode {
  messageId: string
  deliveryId: string
  with: string
  kind: HandoverCodeKind
}

export interface SendCodeInput {
  kind: HandoverCodeKind
  toUserId?: string
  toRelayPointId?: string
  fromRelayPointId?: string
  /** L'envoi à distance expose le code : la personne a été prévenue et le confirme. Le Core refuse sinon (409). */
  remoteAcknowledged: boolean
}

export async function sendParcelCode(parcelId: string, input: SendCodeInput): Promise<SentCode> {
  const res = await apiClient.post(`/api/v1/parcel-codes/${parcelId}/send`, {
    kind: input.kind,
    toUserId: input.toUserId || undefined,
    toRelayPointId: input.toRelayPointId || undefined,
    fromRelayPointId: input.fromRelayPointId || undefined,
    remoteAcknowledged: input.remoteAcknowledged,
  })
  return res.data
}

export async function forwardParcelCode(
  messageId: string,
  input: { toUserId?: string; toRelayPointId?: string; remoteAcknowledged: boolean },
): Promise<SentCode> {
  const res = await apiClient.post(`/api/v1/parcel-codes/messages/${messageId}/forward`, {
    toUserId: input.toUserId || undefined,
    toRelayPointId: input.toRelayPointId || undefined,
    remoteAcknowledged: input.remoteAcknowledged,
  })
  return res.data
}

/** Le code d'un message CODE. Jamais gardé : la réponse n'est ni mise en cache ni reprise ailleurs que dans la bulle. */
export async function revealParcelCode(messageId: string): Promise<RevealedCode> {
  const res = await apiClient.get(`/api/v1/parcel-codes/messages/${messageId}`, { headers: { 'Cache-Control': 'no-store' } })
  return normalizeRevealed(res.data)
}
