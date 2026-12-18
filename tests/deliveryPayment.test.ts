import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

let server: http.Server
const calls: Array<{ method: string; url: string; body: any }> = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      calls.push({ method: req.method!, url: req.url!, body: raw ? JSON.parse(raw) : undefined })
      const json = (code: number, body?: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json' })
        res.end(body === undefined ? '' : JSON.stringify(body))
      }
      if (req.url === '/api/v1/deliveries/D1/payment' && req.method === 'GET') return json(200, { deliveryId: 'D1', status: 'NOT_SETTLED', amount: 2500, currency: 'XAF', payable: true })
      if (req.url === '/api/v1/deliveries/D403/payment' && req.method === 'GET') return json(403)
      if (req.url === '/api/v1/deliveries/D1/payment/challenge') return json(200, { deliveryId: 'D1', amount: 2500, currency: 'XAF', challengeToken: 'tok', expiresInSeconds: 300, codePreview: '12****' })
      if (req.url === '/api/v1/deliveries/D1/payment' && req.method === 'POST') {
        return JSON.parse(raw).code === '654321' ? json(200, { deliveryId: 'D1', status: 'PAID', payable: false }) : json(400, { detail: 'Code incorrect' })
      }
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('deliveryPaymentService', () => {
  it('lit le statut et traite un 403 comme « non lisible »', async () => {
    vi.resetModules()
    const s = await import('@/services/deliveryPaymentService')
    expect(await s.getPaymentStatus('D1')).toMatchObject({ status: 'NOT_SETTLED', payable: true, amount: 2500 })
    expect(await s.getPaymentStatus('D403')).toBeNull()
  })

  it('enchaîne défi puis confirmation avec le jeton et le code', async () => {
    vi.resetModules()
    const s = await import('@/services/deliveryPaymentService')
    const ch = await s.startPayment('D1')
    expect(ch.challengeToken).toBe('tok')
    await expect(s.confirmPayment('D1', ch.challengeToken, '000000')).rejects.toMatchObject({ response: { status: 400 } })
    const ok = await s.confirmPayment('D1', ch.challengeToken, '654321')
    expect(ok.status).toBe('PAID')
    expect(calls.at(-1)?.body).toEqual({ challengeToken: 'tok', code: '654321' })
  })
})

describe('paymentView / driverPaymentView', () => {
  const unpaid = { deliveryId: 'D', status: 'NOT_SETTLED', payable: true } as any
  const wait = { deliveryId: 'D', status: 'NOT_SETTLED', payable: false } as any

  it('le client peut payer une livraison attribuée, même avant la fin de la course', async () => {
    const { paymentView } = await import('@/services/deliveryPaymentService')
    expect(paymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, payment: unpaid })).toMatchObject({ kind: 'PAYABLE', canPay: true })
    expect(paymentView({ deliveryStatus: 'DELIVERED', tarif: 3000, payment: unpaid })).toMatchObject({ kind: 'PAYABLE', canPay: true })
  })

  it('prix déjà en séquestre : rien à payer, et on le dit', async () => {
    const { paymentView } = await import('@/services/deliveryPaymentService')
    const v = paymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, payment: { ...wait, escrowStatus: 'HELD' } })
    expect(v).toMatchObject({ kind: 'HELD', canPay: false })
    expect(v.hint).toBeTruthy()
  })

  it('espèces, payée, annulée, sans tarif : pas de bouton', async () => {
    const { paymentView } = await import('@/services/deliveryPaymentService')
    expect(paymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, announcementPaymentMethod: 'cash', payment: unpaid })).toMatchObject({ kind: 'CASH', canPay: false })
    expect(paymentView({ deliveryStatus: 'DELIVERED', tarif: 3000, payment: { ...unpaid, status: 'PAID' } })).toMatchObject({ kind: 'PAID', canPay: false })
    expect(paymentView({ deliveryStatus: 'CANCELLED', tarif: 3000, payment: wait })).toMatchObject({ kind: 'NOT_PAYABLE', canPay: false })
    expect(paymentView({ deliveryStatus: 'CREATED', tarif: 0, payment: wait })).toMatchObject({ kind: 'NOT_PAYABLE', canPay: false })
  })

  it('état illisible (403) : on laisse tenter le paiement', async () => {
    const { paymentView } = await import('@/services/deliveryPaymentService')
    expect(paymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, payment: null })).toMatchObject({ kind: 'UNREADABLE', canPay: true })
  })

  it('le livreur voit l\'état de l\'encaissement, sans code à générer', async () => {
    const { driverPaymentView } = await import('@/services/deliveryPaymentService')
    expect(driverPaymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, payment: { ...wait, escrowStatus: 'HELD' } }).hint).toBeTruthy()
    expect(driverPaymentView({ deliveryStatus: 'DELIVERED', tarif: 3000, payment: { ...unpaid, status: 'PAID' } }).label).toBeTruthy()
    expect(driverPaymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, announcementPaymentMethod: 'cash', payment: wait }).hint).toBeTruthy()
    expect(driverPaymentView({ deliveryStatus: 'IN_TRANSIT', tarif: 3000, payment: wait })).not.toHaveProperty('canGenerateCode')
  })
})
