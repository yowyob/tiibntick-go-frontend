import apiClient from '@/lib/axios'
import { openAuthedEventStream } from '@/lib/authedEventStream'
import { parseChatEvent, type ChatAttachment, type ChatEvent, type ChatMessage, type ChatMeta } from '@/lib/chat'

const base = (announcementId: string) => `/api/announcements/${announcementId}/chat`

/** `deliveryPersonId` : le client désigne le livreur avec qui il discute ; le livreur n'en a pas besoin. */
const peerParams = (deliveryPersonId?: string) => (deliveryPersonId ? { deliveryPersonId } : {})

export interface ChatThreadSummary {
  deliveryPersonId: string
  lastMessage: ChatMessage | null
  unread: number
}

export async function listChatMessages(announcementId: string, deliveryPersonId?: string): Promise<ChatMessage[]> {
  const res = await apiClient.get<ChatMessage[]>(base(announcementId), { params: peerParams(deliveryPersonId) })
  return Array.isArray(res.data) ? res.data : []
}

export async function postChatMessage(
  announcementId: string,
  content: string,
  deliveryPersonId?: string,
): Promise<ChatMessage> {
  const res = await apiClient.post<ChatMessage>(base(announcementId), { content }, { params: peerParams(deliveryPersonId) })
  return res.data
}

export async function markChatRead(announcementId: string, deliveryPersonId?: string): Promise<number> {
  const res = await apiClient.post<{ marked: number }>(`${base(announcementId)}/read`, null, {
    params: peerParams(deliveryPersonId),
  })
  return res.data?.marked ?? 0
}

export async function sendChatTyping(announcementId: string, deliveryPersonId?: string): Promise<void> {
  await apiClient.post(`${base(announcementId)}/typing`, null, { params: peerParams(deliveryPersonId) })
}

export async function listChatThreads(announcementId: string): Promise<ChatThreadSummary[]> {
  const res = await apiClient.get<ChatThreadSummary[]>(`${base(announcementId)}/threads`)
  return Array.isArray(res.data) ? res.data : []
}

/**
 * Flux en direct de la conversation (nouveaux messages, accusés de lecture, saisie en cours).
 * Retourne la fonction d'arrêt ; `onStatus` signale l'état de la liaison pour l'afficher.
 */
export function openChatStream(
  announcementId: string,
  deliveryPersonId: string | undefined,
  getToken: () => string | null,
  onEvent: (ev: ChatEvent) => void,
  onStatus?: (status: 'open' | 'error') => void,
): () => void {
  const qs = deliveryPersonId ? `?deliveryPersonId=${encodeURIComponent(deliveryPersonId)}` : ''
  return openAuthedEventStream(
    `/api/core-gateway${base(announcementId)}/stream${qs}`,
    getToken,
    (data) => {
      const ev = parseChatEvent(data)
      if (ev) onEvent(ev)
    },
    (status) => onStatus?.(status),
  )
}

// ── Endpoints de tnt-chat-core que le module Go-Freelancer n'expose pas ───────────────────────────────────────────
// Le module Go-Freelancer (ci-dessus) reste la voie d'envoi, de lecture, de saisie et de flux ; ce qui suit ajoute
// les détails (réactions, épingles, modifications…), les actions sur un message et les réglages de conversation.
// Contexte `NEGOTIATION` ; `with` = id du profil livreur (le livreur n'en a pas besoin).

const CORE_CHAT = '/api/v1/chat'
const core = (announcementId: string) => `${CORE_CHAT}/NEGOTIATION/${announcementId}`
const withPeer = (deliveryPersonId?: string) => (deliveryPersonId ? { with: deliveryPersonId } : {})
const message = (id: string) => `${CORE_CHAT}/messages/${id}`

/** Détails de chaque message : réponse, modification, épingle, suppression, fichiers, réactions. */
export async function getChatDetails(announcementId: string, deliveryPersonId?: string): Promise<Map<string, ChatMeta>> {
  const res = await apiClient.get(`${core(announcementId)}/messages`, { params: withPeer(deliveryPersonId) })
  const out = new Map<string, ChatMeta>()
  for (const m of Array.isArray(res.data) ? res.data : []) {
    out.set(String(m.id), {
      replyToId: m.replyToId ?? null,
      editedAt: m.editedAt ?? null,
      pinned: !!m.pinned,
      removed: !!m.removed,
      attachments: Array.isArray(m.attachments) ? m.attachments : [],
      reactions: m.reactions && typeof m.reactions === 'object' ? m.reactions : {},
    })
  }
  return out
}

export type OutgoingFile = Pick<ChatAttachment, 'fileRef' | 'fileName' | 'mimeType' | 'sizeBytes'>

/**
 * Envoi d'un message qui répond à un autre et/ou porte des fichiers (le module de négociation ne prend que du texte).
 * Retourne le message au format de négociation.
 */
export async function postRichChatMessage(
  announcementId: string,
  content: string,
  deliveryPersonId: string | undefined,
  extra: { replyTo?: string | null; attachments?: OutgoingFile[] },
): Promise<ChatMessage> {
  const res = await apiClient.post(
    `${core(announcementId)}/messages`,
    { content, replyTo: extra.replyTo ?? undefined, attachments: extra.attachments?.length ? extra.attachments : undefined },
    { params: withPeer(deliveryPersonId) },
  )
  const m = res.data
  return {
    id: String(m.id),
    announcementId,
    senderId: String(m.senderId),
    content: m.content ?? '',
    createdAt: m.createdAt,
    readAt: m.readAt ?? null,
    sender: { id: String(m.sender?.id ?? m.senderId), firstName: m.sender?.firstName ?? '', lastName: m.sender?.lastName ?? '', userType: m.sender?.role === 'FREELANCER' ? 'LIVREUR' : 'CLIENT' },
    replyToId: m.replyToId ?? null,
    attachments: Array.isArray(m.attachments) ? m.attachments : [],
  }
}

export async function editChatMessage(messageId: string, content: string): Promise<void> {
  await apiClient.patch(message(messageId), { content })
}

export async function deleteChatMessage(messageId: string): Promise<void> {
  await apiClient.delete(message(messageId))
}

/** Bascule : le même emoji deux fois retire la réaction. */
export async function toggleChatReaction(messageId: string, emoji: string): Promise<boolean> {
  const res = await apiClient.put<{ present: boolean }>(`${message(messageId)}/reaction`, { emoji })
  return !!res.data?.present
}

export async function pinChatMessage(messageId: string, value: boolean): Promise<void> {
  await apiClient.put(`${message(messageId)}/pin`, { value })
}

/** Signale un message aux administrateurs (une fois par message et par personne). */
export async function reportChatMessage(messageId: string, reason: string): Promise<void> {
  await apiClient.post(`${message(messageId)}/report`, { reason })
}

export async function setChatMuted(announcementId: string, value: boolean, deliveryPersonId?: string): Promise<void> {
  await apiClient.put(`${core(announcementId)}/mute`, { value }, { params: withPeer(deliveryPersonId) })
}

export async function setChatArchived(announcementId: string, value: boolean, deliveryPersonId?: string): Promise<void> {
  await apiClient.put(`${core(announcementId)}/archive`, { value }, { params: withPeer(deliveryPersonId) })
}

export async function listBlockedUsers(): Promise<string[]> {
  const res = await apiClient.get(`${CORE_CHAT}/blocks`)
  return Array.isArray(res.data) ? res.data.map(String) : []
}

export async function blockUser(userId: string): Promise<void> {
  await apiClient.put(`${CORE_CHAT}/blocks/${userId}`)
}

export async function unblockUser(userId: string): Promise<void> {
  await apiClient.delete(`${CORE_CHAT}/blocks/${userId}`)
}

/** Total des messages non lus, toutes conversations confondues (la pastille « Messages »). */
export async function getChatUnreadTotal(): Promise<number> {
  const res = await apiClient.get<{ count: number }>(`${CORE_CHAT}/unread-count`)
  return Number(res.data?.count ?? 0)
}

export interface InboxEntry {
  conversationId: string
  contextType: string
  /** Pour une négociation : l'annonce. */
  contextId: string
  status: string
  lastMessageAt: string | null
  lastMessageText: string
  unread: number
}

/** Conversations de l'utilisateur, la plus récente d'abord (`archived` filtre sur son archivage). */
export async function listChatInbox(opts: { archived?: boolean; page?: number; size?: number } = {}): Promise<{ items: InboxEntry[]; total: number }> {
  const res = await apiClient.get(`${CORE_CHAT}/inbox`, { params: opts })
  const items = (Array.isArray(res.data) ? res.data : []).map((i: any) => ({
    conversationId: String(i.conversationId),
    contextType: String(i.contextType),
    contextId: String(i.contextId),
    status: String(i.status ?? 'OPEN'),
    lastMessageAt: i.lastMessageAt ?? null,
    lastMessageText: i.lastMessage?.removed ? '' : String(i.lastMessage?.content ?? ''),
    unread: Number(i.unread ?? 0),
  }))
  return { items, total: Number(res.headers?.['x-total-count'] ?? items.length) }
}
