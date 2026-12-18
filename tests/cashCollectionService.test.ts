import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { confirmRemit, listMyCashCollections, owed, startRemit } from '@/services/cashCollectionService'

describe('cashCollectionService (espèces à reverser)', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('liste les collectes et calcule ce qui reste à reverser', async () => {
    client.get.mockResolvedValue({ data: [
      { deliveryId: 'D1', status: 'OPEN', expectedAmount: 3000, amountToRemit: 150, currency: 'XAF' },
      { deliveryId: 'D2', status: 'REMITTED', amountToRemit: 0 },
    ] })
    const list = await listMyCashCollections()
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/cash-collections/mine')
    expect(list.map(owed)).toEqual([150, 0])
    expect(list[1].currency).toBe('XAF')
  })

  it('défi puis reversement avec le jeton et le code', async () => {
    client.post.mockResolvedValueOnce({ data: { deliveryId: 'D1', challengeToken: 'T', expiresInSeconds: 300, codePreview: '12••' } })
    const ch = await startRemit('D1')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/cash-collections/D1/remit/challenge')
    expect(ch).toMatchObject({ challengeToken: 'T', codePreview: '12••' })
    client.post.mockResolvedValueOnce({ data: { deliveryId: 'D1', status: 'REMITTED', amountToRemit: 0 } })
    const done = await confirmRemit('D1', 'T', '123456')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/cash-collections/D1/remit', { challengeToken: 'T', code: '123456' })
    expect(owed(done)).toBe(0)
  })

  it('une réponse sans liste est lue comme aucune dette', async () => {
    client.get.mockResolvedValue({ data: null })
    expect(await listMyCashCollections()).toEqual([])
  })
})
