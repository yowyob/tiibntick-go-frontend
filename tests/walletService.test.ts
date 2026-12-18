import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

let server: http.Server
let rechargeBody: any
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const json = (code: number, body?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
      if (req.url === '/billing/kernel-wallet/me' && req.method === 'GET') return json(404)
      if (req.url === '/billing/kernel-wallet/me' && req.method === 'POST') return json(201, { id: 'W1', ownerName: 'Jo', balance: 1500.5 })
      if (req.url === '/billing/kernel-wallet/me/recharge') { rechargeBody = JSON.parse(raw); return json(202, { orderId: 'O1', status: 'PENDING', amount: 1000, currency: 'XAF', redirectUrl: 'https://pay.example/x' }) }
      if (req.url?.startsWith('/billing/kernel-wallet/me/recharge-orders')) return json(200, [{ orderId: 'O1', status: 'RECHARGED', amount: 1000 }])
      if (req.url === '/billing/kernel-wallet/me/transactions') return json(200, [{ transactionId: 't1', transactionType: 'CREDIT', amount: 1000, occurredAt: '2026-01-01T00:00:00Z' }])
      json(500)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('walletService', () => {
  it('renvoie null quand le portefeuille n\'existe pas encore, puis le crée', async () => {
    vi.resetModules()
    const s = await import('@/services/walletService')
    expect(await s.getMyWallet()).toBeNull()
    expect(await s.createMyWallet()).toMatchObject({ id: 'W1', balance: 1500.5 })
  })

  it('envoie une recharge avec clé d\'idempotence et opérateur/méthode choisis', async () => {
    vi.resetModules()
    const s = await import('@/services/walletService')
    const o = await s.rechargeWallet({ amount: 1000, provider: 'P', method: 'M', payerReference: '690000000' })
    expect(o.redirectUrl).toBe('https://pay.example/x')
    expect(rechargeBody).toMatchObject({ amount: 1000, currency: 'XAF', provider: 'P', method: 'M', payerReference: '690000000' })
    expect(rechargeBody.idempotencyKey).toBeTruthy()
  })

  it('mappe transactions et recharges', async () => {
    vi.resetModules()
    const s = await import('@/services/walletService')
    expect((await s.getMyTransactions())[0]).toMatchObject({ id: 't1', type: 'CREDIT', amount: 1000 })
    expect((await s.listRechargeOrders())[0]).toMatchObject({ orderId: 'O1', status: 'RECHARGED' })
  })
})
