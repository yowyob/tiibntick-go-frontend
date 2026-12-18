import apiClient from '@/lib/axios'

/**
 * Boîte de notifications de l'application (Core gofp), lue pour l'utilisateur connecté ; les textes sont déjà dans la
 * langue de son compte.
 *   GET    /api/v1/gofp/notifications/mine?page&size   { items, unread, page, size }
 *   POST   /api/v1/gofp/notifications/{id}/read
 *   POST   /api/v1/gofp/notifications/read-all
 *   DELETE /api/v1/gofp/notifications/{id}             marque comme lue
 * 503 = Kernel indisponible : l'écran le dit, sans erreur bruyante.
 */
const BASE = '/api/v1/gofp/notifications'

export interface InboxItem {
  id: string
  type?: string
  title: string
  message: string
  linkKind?: string
  linkId?: string
  createdAt?: string
  read: boolean
}

export interface Inbox {
  items: InboxItem[]
  unread: number
  /** false quand le Core ne peut pas servir la boîte (503, 401, 403). */
  available: boolean
}

export function toInboxItem(raw: any): InboxItem {
  return {
    id: String(raw?.id ?? ''),
    type: raw?.type ?? undefined,
    title: String(raw?.title ?? ''),
    message: String(raw?.message ?? ''),
    linkKind: raw?.linkKind ?? undefined,
    linkId: raw?.linkId ? String(raw.linkId) : undefined,
    createdAt: raw?.createdAt ?? undefined,
    read: !!raw?.readAt,
  }
}

export async function fetchInbox(page = 0, size = 30): Promise<Inbox> {
  try {
    const res = await apiClient.get(`${BASE}/mine`, { params: { page, size } })
    const d = res.data ?? {}
    const items = (Array.isArray(d.items) ? d.items : []).map(toInboxItem).filter((n: InboxItem) => n.id)
    return { items, unread: Number(d.unread ?? items.filter((n: InboxItem) => !n.read).length), available: true }
  } catch (e: any) {
    const s = e?.response?.status
    if (s === 503 || s === 401 || s === 403 || s === 404) return { items: [], unread: 0, available: false }
    throw e
  }
}

export async function markRead(id: string): Promise<void> {
  await apiClient.post(`${BASE}/${id}/read`)
}

export async function markAllRead(): Promise<number> {
  const res = await apiClient.post(`${BASE}/read-all`)
  return Number(res.data?.updated ?? 0)
}

export async function dismiss(id: string): Promise<void> {
  await apiClient.delete(`${BASE}/${id}`)
}
