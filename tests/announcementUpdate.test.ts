import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { flattenAddress, normalizeAnnouncement, toCoreAddress, updateAnnouncement } from '@/services/announcementService'

const coreAddress = { id: 'a1', type: 'PRIMARY', address: { street: 'Rue 1', quarter: 'Bastos', city: 'Yaoundé', region: 'Centre', country: 'Cameroun', coordinates: { latitude: 3.86, longitude: 11.5 } } }

describe('mise à jour d\'une annonce', () => {
  beforeEach(() => { client.put.mockReset(); client.put.mockResolvedValue({ data: {} }) })

  it('renvoie les adresses au format que le Core lit, sans champ à plat', async () => {
    const seen = normalizeAnnouncement({ id: 'x', pricingMode: 'FIXED_PRICE', pickupAddress: coreAddress, deliveryAddress: coreAddress, packet: { designation: 'Sac' } })
    await updateAnnouncement('x', { pickupAddress: seen.pickupAddress, deliveryAddress: seen.deliveryAddress } as any)
    const body = client.put.mock.calls[0][1]
    expect(body.pickupAddress).toEqual(coreAddress)
    expect(body.pickupAddress.street).toBeUndefined()
    expect(body.deliveryAddress.address.region).toBe('Centre')
  })

  it('reconstruit une adresse à plat (sans trace du Core) en { type, address }', () => {
    const out: any = toCoreAddress({ street: 'Rue 2', city: 'Douala', district: 'Akwa', country: 'Cameroun', latitude: 4, longitude: 9, type: 'SECONDARY' })
    expect(out.street).toBeUndefined()
    expect(out).toMatchObject({ type: 'SECONDARY', address: { street: 'Rue 2', quarter: 'Akwa', city: 'Douala', coordinates: { latitude: 4, longitude: 9 } } })
  })

  it('ne garde du colis que ce que le Core accepte', async () => {
    await updateAnnouncement('x', { packet: { designation: 'Sac', weight: 2, id: 'p1', createdAt: 'hier', fragile: false } } as any)
    expect(client.put.mock.calls[0][1].packet).toEqual({ designation: 'Sac', weight: 2, fragile: false })
  })

  it("l'adresse lue à plat garde son origine pour l'écran", () => {
    expect(flattenAddress(coreAddress).street).toBe('Rue 1')
  })
})
