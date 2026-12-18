import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

/** Faux Core : vérifie les vrais appels HTTP du poste médiateur (méthode, chemin, corps). */
let server: http.Server
const calls: Array<{ method: string; url: string; body: any }> = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : undefined
      calls.push({ method: req.method ?? '', url: req.url ?? '', body })
      const json = (code: number, payload?: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json' })
        res.end(payload === undefined ? '' : JSON.stringify(payload))
      }
      if (req.url?.includes('/mediation/rule') && body?.resolutionType === 'BOOM') return json(409, { message: 'Dispute state' })
      if (req.method === 'GET' && req.url?.startsWith('/api/v1/disputes?')) {
        return json(200, { content: [{ id: 'X1', status: 'OPEN' }], page: 0, size: 100, totalElements: 1, hasNext: false, hasPrevious: false })
      }
      json(200, { id: 'X1', status: 'OK' })
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('mediationService', () => {
  it('liste la file du tenant avec pagination large', async () => {
    vi.resetModules()
    const { listTenantDisputes } = await import('@/services/mediationService')
    const page = await listTenantDisputes()
    expect(page.content).toHaveLength(1)
    expect(calls.at(-1)?.url).toContain('size=100')
  })

  it('prend en charge, démarre, tranche, escalade, clôt et confirme avec les bons appels', async () => {
    vi.resetModules()
    const s = await import('@/services/mediationService')
    await s.assignMediator('X1', 'M1')
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/disputes/X1/mediator', body: { mediatorId: 'M1' } })
    await s.startMediation('X1')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/disputes/X1/mediation/start' })
    await s.ruleDispute('X1', {
      resolutionType: 'COMPENSATION_GRANTED', summary: 'ok ok ok ok', mediatorId: 'M1', compensationRequired: true,
      compensationAmount: 5000, compensationCurrency: 'XAF', compensationMethod: 'WALLET_CREDIT', beneficiaryId: 'C1',
    })
    expect(calls.at(-1)).toMatchObject({ url: '/api/v1/disputes/X1/mediation/rule', body: { compensationAmount: 5000, beneficiaryId: 'C1' } })
    await s.escalateDispute('X1', { escalatedBy: 'M1', reason: 'fraude' })
    expect(calls.at(-1)?.url).toBe('/api/v1/disputes/X1/mediation/escalate')
    await s.closeDispute('X1', { closureType: 'EXPIRED', summary: 's', closedBy: 'M1' })
    expect(calls.at(-1)?.url).toBe('/api/v1/disputes/X1/close')
    await s.confirmCompensation('X1', 'PAY-1')
    expect(calls.at(-1)).toMatchObject({ url: '/api/v1/disputes/X1/compensation', body: { paymentReference: 'PAY-1' } })
    await s.verifyEvidence('X1', 'E1', 'M1')
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/disputes/X1/evidences/E1/verify', body: { mediatorId: 'M1' } })
  })

  it('poste une note interne sous le rôle MEDIATOR', async () => {
    vi.resetModules()
    const { postMediatorComment } = await import('@/services/mediationService')
    await postMediatorComment('X1', { authorId: 'M1', content: 'à surveiller', internal: true })
    expect(calls.at(-1)).toMatchObject({
      url: '/api/v1/disputes/X1/comments',
      body: { authorId: 'M1', authorType: 'MEDIATOR', content: 'à surveiller', isInternal: true },
    })
  })

  it('remonte le refus du Core (409) à l’écran', async () => {
    vi.resetModules()
    const { ruleDispute } = await import('@/services/mediationService')
    await expect(
      ruleDispute('X1', { resolutionType: 'BOOM', summary: 's', mediatorId: 'M1', compensationRequired: false }),
    ).rejects.toMatchObject({ response: { status: 409 } })
  })
})
