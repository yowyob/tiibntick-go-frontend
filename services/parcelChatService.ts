import apiClient from '@/lib/axios'
import { openAuthedEventStream } from '@/lib/authedEventStream'
import { parseChatEvent, type ChatEvent, type ChatMessage } from '@/lib/chat'
import { normalizeParcelMessage } from '@/lib/parcelCodes'

/**
 * Messagerie du colis : module de discussion commun du Core, contexte `PARCEL`, identifiant = id de la LIVRAISON.
 * Une conversation est une PAIRE (moi + un interlocuteur) : `with` désigne l'autre partie (`key` de `parties`).
 */
const CORE_CHAT = '/api/v1/chat/PARCEL'
const base = (deliveryId: string) => `${CORE_CHAT}/${deliveryId}`

export async function listParcelMessages(deliveryId: string, withKey: string): Promise<ChatMessage[]> {
  const res = await apiClient.get(`${base(deliveryId)}/messages`, { params: { with: withKey } })
  return (Array.isArray(res.data) ? res.data : []).map((m: unknown) => normalizeParcelMessage(m, deliveryId))
}

export async function postParcelMessage(deliveryId: string, withKey: string, content: string, replyTo?: string | null): Promise<ChatMessage> {
  const res = await apiClient.post(`${base(deliveryId)}/messages`, { content, replyTo: replyTo ?? undefined }, { params: { with: withKey } })
  return normalizeParcelMessage(res.data, deliveryId)
}

export async function markParcelRead(deliveryId: string, withKey: string): Promise<number> {
  const res = await apiClient.post(`${base(deliveryId)}/read`, null, { params: { with: withKey } })
  return Number(res.data?.marked ?? 0)
}

export interface ParcelThreadSummary {
  with: string
  unread: number
}

/** Conversations de la personne sur ce colis (avec le nombre de messages non lus de chacune). */
export async function listParcelThreads(deliveryId: string): Promise<ParcelThreadSummary[]> {
  const res = await apiClient.get(`${base(deliveryId)}/threads`)
  return (Array.isArray(res.data) ? res.data : []).map((t: any) => ({ with: String(t.with), unread: Number(t.unread ?? 0) }))
}

/** Flux en direct de la conversation (messages, lecture, saisie) ; retourne la fonction d'arrêt. */
export function openParcelStream(
  deliveryId: string,
  withKey: string,
  getToken: () => string | null,
  onEvent: (ev: ChatEvent) => void,
  onStatus?: (status: 'open' | 'error') => void,
): () => void {
  return openAuthedEventStream(
    `/api/core-gateway${base(deliveryId)}/stream?with=${encodeURIComponent(withKey)}`,
    getToken,
    (data) => {
      const ev = parseChatEvent(data)
      if (!ev) return
      onEvent(ev.type === 'message' ? { type: 'message', message: normalizeParcelMessage(ev.message, deliveryId) } : ev)
    },
    (status) => onStatus?.(status),
  )
}
