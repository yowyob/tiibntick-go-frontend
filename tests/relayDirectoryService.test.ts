import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { hasRoom, listRelayChoices } from '@/services/relayDirectoryService'

describe('relayDirectoryService', () => {
  beforeEach(() => client.get.mockReset())

  it('liste les relais ouverts avec adresse composée et capacité', async () => {
    client.get.mockResolvedValue({ data: [
      { id: 'P1', coreRelayPointId: 'H1', name: 'Relais Bastos', street: 'Rue 1', quarter: 'Bastos', city: 'Yaoundé', rating: 4.5, parcelCapacity: 20, freePlaces: 3 },
      { id: 'P2', name: 'Plein', freePlaces: 0 },
      { id: '', name: 'sans id' },
    ] })
    const list = await listRelayChoices()
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/relay-point-profiles/active-approved')
    expect(list.map((r) => r.id)).toEqual(['P1', 'P2'])
    expect(list[0]).toMatchObject({ address: 'Rue 1, Bastos, Yaoundé', rating: 4.5, freePlaces: 3 })
    expect(list.map(hasRoom)).toEqual([true, false])
  })

  it("D-403 : les images du point passent par la passerelle du front, six au plus ; une adresse complète est gardée", async () => {
    client.get.mockResolvedValue({ data: [
      { id: 'P1', name: 'Relais A', photoUrls: ['uploads/images/point_1.jpg', 'https://cdn.example/b.png', '', ...Array.from({ length: 6 }, (_, i) => `uploads/images/point_x${i}.jpg`)] },
      { id: 'P2', name: 'Sans image' },
    ] })
    const [a, b] = await listRelayChoices()
    expect(a.photoUrls).toHaveLength(6)
    expect(a.photoUrls?.slice(0, 2)).toEqual(['/api/core-gateway/uploads/images/point_1.jpg', 'https://cdn.example/b.png'])
    expect(b.photoUrls).toEqual([])
  })

  it('capacité inconnue : on ne bloque pas le dépôt', () => {
    expect(hasRoom({ id: 'x', name: 'x', address: '' })).toBe(true)
  })
})
