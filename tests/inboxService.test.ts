import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { dismiss, fetchInbox, markAllRead, markRead } from '@/services/inboxService'

describe('inboxService', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset(); client.delete.mockReset() })

  it('lit la boîte : lu = readAt renseigné, compteur du Core', async () => {
    client.get.mockResolvedValue({ data: { unread: 1, page: 0, size: 30, items: [
      { id: 'a', type: 'DELIVERY', title: 'Colis pris', message: 'En route', readAt: null, createdAt: '2026-12-01T10:00:00Z', linkKind: 'DELIVERY', linkId: 'D1' },
      { id: 'b', title: 'Vu', message: 'x', readAt: '2026-12-01T11:00:00Z' },
    ] } })
    const r = await fetchInbox()
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/notifications/mine', { params: { page: 0, size: 30 } })
    expect(r.available).toBe(true)
    expect(r.unread).toBe(1)
    expect(r.items.map((n) => n.read)).toEqual([false, true])
    expect(r.items[0]).toMatchObject({ title: 'Colis pris', linkKind: 'DELIVERY', linkId: 'D1' })
  })

  it('Kernel indisponible (503) : boîte indisponible, sans exception ; autre panne : exception', async () => {
    client.get.mockRejectedValueOnce({ response: { status: 503 } })
    expect(await fetchInbox()).toEqual({ items: [], unread: 0, available: false })
    client.get.mockRejectedValueOnce({ response: { status: 500 } })
    await expect(fetchInbox()).rejects.toBeTruthy()
  })

  it('marque une, toutes, ou retire une notification', async () => {
    client.post.mockResolvedValueOnce({ data: {} })
    await markRead('a')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/notifications/a/read')
    client.post.mockResolvedValueOnce({ data: { updated: 3 } })
    expect(await markAllRead()).toBe(3)
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/notifications/read-all')
    client.delete.mockResolvedValueOnce({})
    await dismiss('a')
    expect(client.delete).toHaveBeenCalledWith('/api/v1/gofp/notifications/a')
  })
})
