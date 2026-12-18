import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import zlib from 'node:zlib'
import type { AddressInfo } from 'node:net'
import { NextRequest } from 'next/server'

/** Faux Core qui compresse comme Spring (`server.compression`, > 2 Ko) quand le client accepte gzip. */
let server: http.Server
const bigPayload = { items: Array.from({ length: 200 }, (_, i) => ({ id: i, label: `Modèle tarifaire ${i}` })) }

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const json = Buffer.from(JSON.stringify(bigPayload))
    if (req.url === '/gz' && String(req.headers['accept-encoding']).includes('gzip')) {
      const gz = zlib.gzipSync(json)
      res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': gz.length })
      return res.end(gz)
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(json)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('proxyToCore', () => {
  it('ne relaie pas content-encoding : le corps est déjà décompressé par fetch', async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const req = new NextRequest('http://localhost/api/core-gateway/gz', { headers: { 'accept-encoding': 'gzip, deflate, br' } })
    const res = await proxyToCore(req, '/gz')
    expect(res.status).toBe(200)
    // Régression « Network Error » : un content-encoding: gzip sur un corps déjà décodé fait échouer le navigateur.
    expect(res.headers.get('content-encoding')).toBeNull()
    expect(await res.json()).toEqual(bigPayload)
  })

  it('relaie normalement une réponse non compressée', async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const res = await proxyToCore(new NextRequest('http://localhost/api/core-gateway/plain'), '/plain')
    expect(res.headers.get('content-encoding')).toBeNull()
    expect(await res.json()).toEqual(bigPayload)
  })
})
