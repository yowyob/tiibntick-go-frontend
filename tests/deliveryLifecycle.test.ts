import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

/** Faux Core local : vérifie les vrais appels HTTP émis par le service de cycle de vie. */
let server: http.Server
const patches: Array<{ url: string; body: any }> = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const json = (code: number, body?: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json' })
        res.end(body === undefined ? '' : JSON.stringify(body))
      }
      if (req.method === 'GET' && req.url === '/api/v1/deliveries/freelancer/F1') {
        return json(200, [
          { id: 'D1', announcementId: 'A1', freelancerId: 'F1', status: 'CREATED', tarif: 2500, announcementTitle: 'Colis A', freelancerFirstName: 'Jo' },
          { id: 'D2', announcementId: 'A-missing', freelancerId: 'F1', status: 'DELIVERED', tarif: 1000 },
        ])
      }
      if (req.method === 'GET' && req.url === '/api/announcements/A1') {
        return json(200, { id: 'A1', title: 'Colis A', pickupAddress: { city: 'Douala' }, deliveryAddress: { city: 'Yaoundé' } })
      }
      if (req.method === 'GET' && req.url === '/api/announcements/A-missing') return json(404)
      if (req.method === 'PATCH' && req.url === '/api/v1/deliveries/D1/status') {
        const body = JSON.parse(raw)
        patches.push({ url: req.url, body })
        if (body.status === 'PICKED_UP' && body.confirmationCode !== '123456') return json(400)
        return json(200, { id: 'D1', status: body.status, tarif: 2500 })
      }
      if (req.method === 'PATCH' && req.url?.startsWith('/api/v1/deliveries/D1/cancel')) {
        patches.push({ url: req.url, body: undefined })
        return json(200, { id: 'D1', status: 'CANCELLED', tarif: 2500 })
      }
      if (req.method === 'PATCH' && req.url?.startsWith('/api/v1/deliveries/D2/cancel')) {
        return json(409, { message: 'Cannot transition delivery from [IN_TRANSIT] to [CANCELLED]' })
      }
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('deliveryLifecycle', () => {
  it('joint les livraisons du livreur à leurs annonces et tolère une annonce introuvable', async () => {
    vi.resetModules()
    const { loadDriverDeliveries } = await import('@/services/deliveryLifecycle')
    const list = await loadDriverDeliveries('F1')
    expect(list).toHaveLength(2)
    expect(list[0].delivery.id).toBe('D1')
    expect(list[0].delivery.tarif).toBe(2500)
    expect(list[0].announcement?.deliveryAddress.city).toBe('Yaoundé')
    expect(list[1].announcement).toBeUndefined()
  })

  it('envoie le code de confirmation et propage le refus du Core', async () => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    await expect(setDeliveryStatus('D1', 'PICKED_UP', { confirmationCode: '000000' })).rejects.toMatchObject({ response: { status: 400 } })
    const ok = await setDeliveryStatus('D1', 'PICKED_UP', { confirmationCode: '123456' })
    expect(ok.status).toBe('PICKED_UP')
    expect(patches.at(-1)?.body).toMatchObject({ status: 'PICKED_UP', confirmationCode: '123456' })
  })

  it('exige un code pour PICKED_UP et DELIVERED seulement', async () => {
    const { nextDriverStep } = await import('@/services/deliveryLifecycle')
    expect(nextDriverStep('ASSIGNED')).toMatchObject({ to: 'PICKED_UP', needsCode: true })
    expect(nextDriverStep('PICKED_UP')?.to).toBe('IN_TRANSIT'); expect(nextDriverStep('PICKED_UP')?.needsCode).toBeFalsy()
    expect(nextDriverStep('IN_TRANSIT')).toMatchObject({ to: 'DELIVERED', needsCode: true })
    expect(nextDriverStep('OUT_FOR_DELIVERY')).toMatchObject({ to: 'DELIVERED', needsCode: true })
    expect(nextDriverStep('DELIVERED')).toBeNull()
  })

  it('ne propose rien tant que le Core n\'a pas affecté le livreur, ni pendant un incident', async () => {
    const { driverSteps } = await import('@/services/deliveryLifecycle')
    for (const s of ['CREATED', 'INCIDENT_REPORTED', 'PAUSED_BY_INCIDENT', 'INCIDENT_HANDOVER', 'FAILED', 'CANCELLED', 'DELIVERED']) {
      expect(driverSteps(s), s).toEqual([])
    }
  })

  it('propose le dépôt au relais seulement si l\'expéditeur en a choisi un', async () => {
    const { driverSteps } = await import('@/services/deliveryLifecycle')
    expect(driverSteps('IN_TRANSIT').map((s) => s.to)).toEqual(['DELIVERED', 'DELIVERY_ATTEMPT_FAILED'])
    const withRelay = driverSteps('IN_TRANSIT', { destinationRelayPointId: 'R1' })
    expect(withRelay.map((s) => s.to)).toEqual(['DELIVERED', 'AT_RELAY_HUB', 'DELIVERY_ATTEMPT_FAILED'])
    expect(withRelay[1].relayPointId).toBe('R1')
  })

  it('un échec de remise exige un motif, puis laisse réessayer', async () => {
    const { driverSteps } = await import('@/services/deliveryLifecycle')
    expect(driverSteps('OUT_FOR_DELIVERY').find((s) => s.to === 'DELIVERY_ATTEMPT_FAILED')).toMatchObject({ needsReason: true, secondary: true })
    expect(driverSteps('DELIVERY_ATTEMPT_FAILED').map((s) => s.to)).toEqual(['OUT_FOR_DELIVERY'])
    expect(driverSteps('AT_RELAY_HUB').map((s) => s.to)).toEqual(['OUT_FOR_DELIVERY', 'IN_TRANSIT'])
  })

  it('lit l\'ancien nom AT_RELAY_POINT comme AT_RELAY_HUB et range les statuts', async () => {
    const { driverSteps, normalizeCoreDelivery, ACTIVE_STATUSES, FINISHED_STATUSES } = await import('@/services/deliveryLifecycle')
    expect(normalizeCoreDelivery({ id: 'D', status: 'at_relay_point' }).status).toBe('AT_RELAY_HUB')
    expect(driverSteps('AT_RELAY_POINT').map((s) => s.to)).toEqual(['OUT_FOR_DELIVERY', 'IN_TRANSIT'])
    expect(ACTIVE_STATUSES).toEqual(expect.arrayContaining(['ASSIGNED', 'AT_RELAY_HUB', 'OUT_FOR_DELIVERY', 'DELIVERY_ATTEMPT_FAILED', 'INCIDENT_REPORTED', 'PAUSED_BY_INCIDENT', 'INCIDENT_HANDOVER']))
    expect(ACTIVE_STATUSES).not.toContain('CREATED')
    expect(FINISHED_STATUSES).toEqual(expect.arrayContaining(['DELIVERED', 'FAILED', 'CANCELLED']))
  })

  it('transmet le motif d\'un échec au Core', async () => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    await setDeliveryStatus('D1', 'DELIVERY_ATTEMPT_FAILED', { reason: 'CLIENT_ABSENT_AT_DELIVERY' })
    expect(patches.at(-1)?.body).toMatchObject({ status: 'DELIVERY_ATTEMPT_FAILED', reason: 'CLIENT_ABSENT_AT_DELIVERY' })
  })

  it('annule une livraison avec son motif et remonte le refus du Core pour un colis en route', async () => {
    vi.resetModules()
    const { cancelDelivery, coreErrorMessage } = await import('@/services/deliveryLifecycle')
    const ok = await cancelDelivery('D1', 'Changement de plan')
    expect(ok.status).toBe('CANCELLED')
    expect(patches.at(-1)?.url).toContain('reason=Changement')
    const err = await cancelDelivery('D2').catch((e) => e)
    expect(err.response.status).toBe(409)
    expect(coreErrorMessage(err)).toContain('IN_TRANSIT')
  })
})
