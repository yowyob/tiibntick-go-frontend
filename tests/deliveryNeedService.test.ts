import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { createDeliveryNeed, getHandoverCodes, listMyNeeds, needForAnnouncement, requiredVehicleFrom, toNeedPayload } from '@/services/deliveryNeedService'

const base = {
  title: 'Envoi de colis',
  sender: { firstName: ' Ada ', lastName: 'Ngo', phone: '+237600000001' },
  recipient: { firstName: 'Bob', lastName: '', phone: '+237600000002' },
  pickupAddress: { address: { street: 'A' } },
  deliveryAddress: { address: { street: 'B' } },
  packet: { designation: 'Colis', weight: 2 },
}

describe('deliveryNeedService (besoin Go)', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('un seul véhicule coché devient une exigence, plusieurs ne le sont pas', () => {
    expect(requiredVehicleFrom(['MOTORBIKE'])).toBe('MOTORBIKE')
    expect(requiredVehicleFrom(['MOTORBIKE', 'CAR'])).toBeUndefined()
    expect(requiredVehicleFrom(['MOTORBIKE', 'BIKE'])).toBe('MOTORBIKE')
    expect(requiredVehicleFrom(['truck', 'VAN'])).toBe('TRUCK')
    expect(requiredVehicleFrom([])).toBeUndefined()
    expect(requiredVehicleFrom('CAR')).toBe('CAR')
    expect(requiredVehicleFrom('MOTORBIKE,CAR')).toBeUndefined()
  })

  it('construit la charge du Core : contacts nettoyés, pas de prix ni de mode (le Core tarife)', () => {
    const p = toNeedPayload({ ...base, transportMethods: ['MOTORBIKE'], distanceKm: 4.2, durationMinutes: 12.6, paymentMethod: 'cash' })
    expect(p).toMatchObject({
      title: 'Envoi de colis', transportMethod: 'MOTORBIKE', requiredVehicleType: 'MOTORBIKE', distance: 4.2, duration: 13,
      paymentMethod: 'cash', senderFirstName: 'Ada', recipientFirstName: 'Bob',
    })
    expect(p.recipientLastName).toBeUndefined()
    expect(p).not.toHaveProperty('amount')
    expect(p).not.toHaveProperty('pricingMode')
  })

  it('transmet l\'e-mail du destinataire rogné, et rien quand il est vide', () => {
    expect(toNeedPayload({ ...base, recipient: { ...base.recipient, email: ' bob@example.org ' } }).recipientEmail).toBe('bob@example.org')
    expect(toNeedPayload({ ...base, recipient: { ...base.recipient, email: '   ' } }).recipientEmail).toBeUndefined()
    expect(toNeedPayload(base).recipientEmail).toBeUndefined()
  })

  it('transmet le relais choisi et la durée de garde seulement ensemble', () => {
    expect(toNeedPayload({ ...base, targetRelayPointId: 'R1', requestedStorageDays: 5 })).toMatchObject({ targetRelayPointId: 'R1', requestedStorageDays: 5 })
    expect(toNeedPayload({ ...base, requestedStorageDays: 5 }).requestedStorageDays).toBeUndefined()
  })

  it('crée le besoin et relit son annonce', async () => {
    client.post.mockResolvedValue({ data: { id: 'N1', status: 'PENDING', announcementId: 'A1', userId: 'U1' } })
    const n = await createDeliveryNeed(base)
    expect(client.post.mock.calls[0][0]).toBe('/api/delivery-needs')
    expect(n).toMatchObject({ id: 'N1', announcementId: 'A1', status: 'PENDING' })
  })

  it('retrouve le besoin d\'une annonce', async () => {
    client.get.mockResolvedValue({ data: [{ id: 'N1', announcementId: 'A1' }, { id: 'N2', announcementId: 'A2' }] })
    const needs = await listMyNeeds('U1')
    expect(client.get).toHaveBeenCalledWith('/api/delivery-needs/user/U1')
    expect(needForAnnouncement(needs, 'A2')?.id).toBe('N2')
    expect(needForAnnouncement(needs, 'AX')).toBeUndefined()
    expect(await listMyNeeds('')).toEqual([])
  })

  it('lit les codes de remise ; pas de livreur (409) ou pas propriétaire (403) = rien à afficher', async () => {
    client.get.mockResolvedValueOnce({ data: { pickupCode: '111111', deliveryCode: '222222', deliveryStatus: 'ASSIGNED' } })
    expect(await getHandoverCodes('N1')).toEqual({ pickupCode: '111111', deliveryCode: '222222', deliveryStatus: 'ASSIGNED' })
    client.get.mockRejectedValueOnce({ response: { status: 409 } })
    expect(await getHandoverCodes('N1')).toBeNull()
    client.get.mockRejectedValueOnce({ response: { status: 403 } })
    expect(await getHandoverCodes('N1')).toBeNull()
    client.get.mockRejectedValueOnce({ response: { status: 500 } })
    await expect(getHandoverCodes('N1')).rejects.toBeTruthy()
  })
})
