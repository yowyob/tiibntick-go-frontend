import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

/** Faux Core : reproduit la réponse réelle quand aucun livreur n'a encore pris l'annonce (400 « Delivery not found »). */
let server: http.Server
const hits: string[] = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = req.url ?? ''
    hits.push(url)
    const json = (code: number, body?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
    if (url === '/api/v1/deliveries/tracking/announcement/A1') return json(400, { title: 'Invalid Request', status: 400, detail: 'Delivery not found for announcement: A1' })
    if (url === '/api/v1/deliveries/tracking/announcement/GHOST') return json(404)
    if (url === '/api/v1/deliveries/tracking/announcement/BOOM') return json(500)
    if (url === '/api/announcements/A1') return json(200, { id: 'A1', title: 'Colis fragile', trackingCode: 'TNT-1', pickupAddress: { city: 'Douala' }, deliveryAddress: { city: 'Yaoundé' } })
    json(404)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('suivi avant toute livraison', () => {
  it("affiche l'annonce « en attente de livreur » au lieu d'échouer quand le Core dit « Delivery not found »", async () => {
    vi.resetModules()
    const { getAnnouncementTracking } = await import('@/services/deliveryService')
    const t = await getAnnouncementTracking('A1')
    expect(t).toMatchObject({ announcementId: 'A1', trackingCode: 'TNT-1', status: 'PENDING' })
    expect(t.colis.designation).toBe('Colis fragile')
    expect(t.from.label).toContain('Douala')
  })

  it("remonte l'erreur quand ni livraison ni annonce n'existent, et pour une vraie panne", async () => {
    vi.resetModules()
    const { getAnnouncementTracking } = await import('@/services/deliveryService')
    await expect(getAnnouncementTracking('GHOST')).rejects.toMatchObject({ response: { status: 404 } })
    await expect(getAnnouncementTracking('BOOM')).rejects.toMatchObject({ response: { status: 500 } })
  })
})
