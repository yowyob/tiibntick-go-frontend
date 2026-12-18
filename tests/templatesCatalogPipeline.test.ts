import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import zlib from 'node:zlib'
import type { AddressInfo } from 'node:net'
import { NextRequest } from 'next/server'
import { asList, toTemplate } from '@/services/billingTemplatesService'

/** Réponse du Core pour GET /api/v1/billing/templates : tableau de PolicyTemplateResponse, compressé comme Spring (> 2 Ko). */
const catalog = Array.from({ length: 12 }, (_, i) => ({
  id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
  templateCode: `TPL-${i}`,
  name: `Modèle ${i}`,
  description: 'x'.repeat(200),
  category: 'BASE',
  applicableTo: ['AGENCY', 'FREELANCER_ORG'],
  parameters: [{ key: 'base_price', labelFr: 'Prix de base', labelEn: 'Base price', defaultValue: '500', minValue: '100', maxValue: '5000', unit: 'XAF', type: 'MONEY', helpText: 'h' }],
  defaultDslRules: 'RULE …',
  active: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
}))

let server: http.Server
beforeAll(async () => {
  server = http.createServer((req, res) => {
    const json = Buffer.from(JSON.stringify(catalog))
    if (String(req.headers['accept-encoding']).includes('gzip')) {
      const gz = zlib.gzipSync(json)
      res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': gz.length, vary: 'Accept-Encoding' })
      return res.end(gz)
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(json)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('catalogue des modèles : Core → proxy → parseur', () => {
  it('12 modèles compressés en gzip ressortent en 12 modèles lisibles', async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const req = new NextRequest('http://localhost:3000/api/core-gateway/api/v1/billing/templates?ownerType=FREELANCER_ORG', {
      headers: { 'accept-encoding': 'gzip, deflate, br', authorization: 'Bearer t' },
    })
    const res = await proxyToCore(req, '/api/v1/billing/templates')
    expect(res.status).toBe(200)
    const body = await res.json()
    const list = asList(body).map(toTemplate)
    expect(list).toHaveLength(12)
    expect(list[0]).toMatchObject({ templateCode: 'TPL-0', applicableTo: ['AGENCY', 'FREELANCER_ORG'], active: true })
    expect(list[0].parameters[0]).toMatchObject({ key: 'base_price', defaultValue: '500' })
  })
})
